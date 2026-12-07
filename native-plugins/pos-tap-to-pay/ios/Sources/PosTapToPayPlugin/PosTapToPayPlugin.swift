import Foundation
import UIKit
import WebKit
import Capacitor
import StripeTerminal
import ProximityReader

/// レジのカードタッチ（Tap to Pay on iPhone）。お客様のカードやスマホを、この iPhone にかざしてもらう。
/// 会計（PaymentIntent）はウェブのレジが作り、ここではカードを読んで支払いを確定するだけ。
/// Stripe Terminal の鍵（Connection Token）は、アプリのログインのまま MachiGlyph の API から受け取る。
@objc(PosTapToPayPlugin)
public class PosTapToPayPlugin: CAPPlugin, CAPBridgedPlugin, DiscoveryDelegate, TapToPayReaderDelegate {
    public let identifier = "PosTapToPayPlugin"
    public let jsName = "PosTapToPay"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isSupported", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "collect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showHowToTap", returnType: CAPPluginReturnPromise)
    ]

    private var tokenProvider: WebViewTokenProvider?
    private var discoverCancelable: Cancelable?
    private var collectCancelable: Cancelable?
    private var discoveredReaders: [Reader] = []
    private var discoveredContinuation: CheckedContinuation<Reader?, Never>?
    private var busy = false

    // MARK: - この iPhone で使えるか

    @objc func isSupported(_ call: CAPPluginCall) {
        // Apple の許可（entitlement）を付けたビルドだけ使う。許可が出たら Info.plist の MGTapToPayEnabled を true にする
        guard Bundle.main.object(forInfoDictionaryKey: "MGTapToPayEnabled") as? Bool == true else {
            call.resolve(["supported": false, "reason": "not enabled in this build"])
            return
        }
        // 初期化してから聞く（初期化だけでは通信しない）
        DispatchQueue.main.async {
            guard let origin = call.getString("origin"), let originUrl = URL(string: origin) else {
                call.resolve(["supported": false, "reason": "origin is required"])
                return
            }
            self.ensureInitialized(origin: originUrl)
            let result = Terminal.shared.supportsReaders(of: .tapToPay, discoveryMethod: .tapToPay, simulated: false)
            switch result {
            case .success:
                call.resolve(["supported": true])
            case .failure(let error):
                call.resolve(["supported": false, "reason": error.localizedDescription])
            }
        }
    }

    // MARK: - かざし方の説明（Apple の決まり：はじめて使う前に見せる）

    /// iOS 18 以上は Apple が用意した「かざし方」の画面を出す（言葉も Apple が日本語にしてくれる）。
    /// それより前の iOS では shown: false を返し、ウェブ側で用意した説明を出す。
    @objc func showHowToTap(_ call: CAPPluginCall) {
        guard #available(iOS 18.0, *) else {
            call.resolve(["shown": false, "reason": "requires iOS 18"])
            return
        }
        Task { @MainActor in
            guard let vc = self.bridge?.viewController else {
                call.resolve(["shown": false, "reason": "no view controller"])
                return
            }
            do {
                let discovery = ProximityReaderDiscovery()
                let content = try await discovery.content(for: .payment(.howToTap))
                try await discovery.presentContent(content, from: vc)
                call.resolve(["shown": true])
            } catch {
                call.resolve(["shown": false, "reason": error.localizedDescription])
            }
        }
    }

    // MARK: - カードを読む

    /// 引数：origin（MachiGlyph のサイト）、clientSecret（PaymentIntent）、locationId、onBehalfOf（主催者の Stripe アカウント）、merchantDisplayName
    @objc func collect(_ call: CAPPluginCall) {
        guard let origin = call.getString("origin"), let originUrl = URL(string: origin), originUrl.scheme == "https",
              let clientSecret = call.getString("clientSecret"), !clientSecret.isEmpty,
              let locationId = call.getString("locationId"), !locationId.isEmpty else {
            call.reject("origin, clientSecret and locationId are required")
            return
        }
        let onBehalfOf = call.getString("onBehalfOf")
        let merchantName = call.getString("merchantDisplayName")

        DispatchQueue.main.async {
            guard !self.busy else {
                call.reject("busy", "BUSY")
                return
            }
            self.busy = true
            self.ensureInitialized(origin: originUrl)
            Task { @MainActor in
                defer { self.busy = false }
                do {
                    try await self.connectIfNeeded(locationId: locationId, onBehalfOf: onBehalfOf, merchantName: merchantName)
                    let intent = try await self.retrieve(clientSecret: clientSecret)
                    let collected = try await self.collectPaymentMethod(intent)
                    let confirmed = try await self.confirm(collected)
                    call.resolve(["status": "paid", "paymentIntentId": confirmed.stripeId ?? ""])
                } catch {
                    let ns = error as NSError
                    let canceled = ns.domain == "com.stripe-terminal" && (ns.code == ErrorCode.canceled.rawValue)
                    call.resolve([
                        "status": canceled ? "canceled" : "failed",
                        "message": ns.localizedDescription,
                    ])
                }
            }
        }
    }

    @objc func cancel(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let target = self.collectCancelable ?? self.discoverCancelable
            guard let target = target, !target.completed else {
                call.resolve(["canceled": false])
                return
            }
            target.cancel { error in
                call.resolve(["canceled": error == nil])
            }
        }
    }

    // MARK: - 中身

    private func ensureInitialized(origin: URL) {
        let tokenUrl = origin.appendingPathComponent("api/organizer/pos/terminal/connection-token")
        if Terminal.isInitialized() {
            tokenProvider?.tokenUrl = tokenUrl
            return
        }
        let provider = WebViewTokenProvider(tokenUrl: tokenUrl, webView: bridge?.webView)
        tokenProvider = provider
        Terminal.initWithTokenProvider(provider)
    }

    @MainActor
    private func connectIfNeeded(locationId: String, onBehalfOf: String?, merchantName: String?) async throws {
        if Terminal.shared.connectionStatus == .connected { return }
        let config = try TapToPayDiscoveryConfigurationBuilder().build()
        let reader: Reader? = await withCheckedContinuation { (cont: CheckedContinuation<Reader?, Never>) in
            self.discoveredContinuation = cont
            self.discoverCancelable = Terminal.shared.discoverReaders(config, delegate: self) { [weak self] error in
                guard let self = self else { return }
                // 見つかる前に終わった（失敗・取り消し）
                if let cont = self.discoveredContinuation {
                    self.discoveredContinuation = nil
                    _ = error
                    cont.resume(returning: nil)
                }
            }
        }
        guard let reader = reader else {
            throw NSError(domain: "machiglyph.pos", code: 1, userInfo: [NSLocalizedDescriptionKey: "この iPhone ではカードタッチを始められませんでした"])
        }
        let builder = TapToPayConnectionConfigurationBuilder(delegate: self, locationId: locationId)
        if let onBehalfOf = onBehalfOf, !onBehalfOf.isEmpty { builder.setOnBehalfOf(onBehalfOf) }
        if let merchantName = merchantName, !merchantName.isEmpty { builder.setMerchantDisplayName(merchantName) }
        let connectionConfig = try builder.build()
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
            Terminal.shared.connectReader(reader, connectionConfig: connectionConfig) { _, error in
                if let error = error { cont.resume(throwing: error) } else { cont.resume() }
            }
        }
    }

    @MainActor
    private func retrieve(clientSecret: String) async throws -> PaymentIntent {
        try await withCheckedThrowingContinuation { cont in
            Terminal.shared.retrievePaymentIntent(clientSecret: clientSecret) { intent, error in
                if let intent = intent { cont.resume(returning: intent) } else { cont.resume(throwing: error ?? Self.unknown) }
            }
        }
    }

    @MainActor
    private func collectPaymentMethod(_ intent: PaymentIntent) async throws -> PaymentIntent {
        try await withCheckedThrowingContinuation { cont in
            self.collectCancelable = Terminal.shared.collectPaymentMethod(intent) { collected, error in
                self.collectCancelable = nil
                if let collected = collected { cont.resume(returning: collected) } else { cont.resume(throwing: error ?? Self.unknown) }
            }
        }
    }

    @MainActor
    private func confirm(_ intent: PaymentIntent) async throws -> PaymentIntent {
        try await withCheckedThrowingContinuation { cont in
            _ = Terminal.shared.confirmPaymentIntent(intent) { confirmed, error in
                if let confirmed = confirmed { cont.resume(returning: confirmed) } else { cont.resume(throwing: error ?? Self.unknown) }
            }
        }
    }

    private static let unknown = NSError(domain: "machiglyph.pos", code: 0, userInfo: [NSLocalizedDescriptionKey: "カードタッチに失敗しました"])

    // MARK: - DiscoveryDelegate

    public func terminal(_ terminal: Terminal, didUpdateDiscoveredReaders readers: [Reader]) {
        guard let first = readers.first, let cont = discoveredContinuation else { return }
        discoveredContinuation = nil
        cont.resume(returning: first)
    }

    // MARK: - TapToPayReaderDelegate（画面は iPhone の仕組みが出すので、ここでは何もしない）

    public func tapToPayReader(_ reader: Reader, didStartInstallingUpdate update: ReaderSoftwareUpdate, cancelable: Cancelable?) {}
    public func tapToPayReader(_ reader: Reader, didReportReaderSoftwareUpdateProgress progress: Float) {}
    public func tapToPayReader(_ reader: Reader, didFinishInstallingUpdate update: ReaderSoftwareUpdate?, error: Error?) {}
    public func tapToPayReader(_ reader: Reader, didRequestReaderInput inputOptions: ReaderInputOptions) {}
    public func tapToPayReader(_ reader: Reader, didRequestReaderDisplayMessage displayMessage: ReaderDisplayMessage) {}
}

/// アプリの画面（WKWebView）のログインの cookie を付けて、MachiGlyph の API から Connection Token を受け取る
final class WebViewTokenProvider: NSObject, ConnectionTokenProvider {
    var tokenUrl: URL
    weak var webView: WKWebView?

    init(tokenUrl: URL, webView: WKWebView?) {
        self.tokenUrl = tokenUrl
        self.webView = webView
    }

    func fetchConnectionToken(_ completion: @escaping ConnectionTokenCompletionBlock) {
        let url = tokenUrl
        DispatchQueue.main.async { [weak self] in
            guard let store = self?.webView?.configuration.websiteDataStore.httpCookieStore else {
                completion(nil, NSError(domain: "machiglyph.pos", code: 2, userInfo: [NSLocalizedDescriptionKey: "ログインを確かめられませんでした"]))
                return
            }
            store.getAllCookies { all in
                let host = url.host ?? ""
                let cookies = all.filter { cookie in
                    let domain = cookie.domain.hasPrefix(".") ? String(cookie.domain.dropFirst()) : cookie.domain
                    return host == domain || host.hasSuffix("." + domain)
                }
                var request = URLRequest(url: url)
                request.httpMethod = "POST"
                request.httpShouldHandleCookies = false
                for (key, value) in HTTPCookie.requestHeaderFields(with: cookies) {
                    request.setValue(value, forHTTPHeaderField: key)
                }
                URLSession.shared.dataTask(with: request) { data, response, error in
                    if let error = error {
                        completion(nil, error)
                        return
                    }
                    let json = (try? JSONSerialization.jsonObject(with: data ?? Data())) as? [String: Any]
                    if let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
                       let secret = json?["secret"] as? String {
                        completion(secret, nil)
                    } else {
                        let message = (json?["error"] as? String) ?? "カードタッチの準備に失敗しました"
                        completion(nil, NSError(domain: "machiglyph.pos", code: 3, userInfo: [NSLocalizedDescriptionKey: message]))
                    }
                }.resume()
            }
        }
    }
}
