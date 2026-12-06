import Foundation
import UIKit
import WebKit
import Capacitor
import StripeConnect

/// 売上受取設定（Stripe Connect のアカウント登録）を、アプリの中で入力する。
/// ウェブの埋め込みの部品はアプリの中では Stripe のログインの窓が開けず止まるため、Stripe の iPhone 用の部品を使う。
/// 鍵（Account Session）は、アプリのログインのまま MachiGlyph の API（/api/connect/account-session）から受け取る。
@objc(StripeConnectOnboardingPlugin)
public class StripeConnectOnboardingPlugin: CAPPlugin, CAPBridgedPlugin, AccountOnboardingControllerDelegate {
    public let identifier = "StripeConnectOnboardingPlugin"
    public let jsName = "StripeConnectOnboarding"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "close", returnType: CAPPluginReturnPromise)
    ]

    private var manager: EmbeddedComponentManager?
    private var controller: AccountOnboardingController?
    private var pendingCall: CAPPluginCall?

    @objc func open(_ call: CAPPluginCall) {
        guard let publishableKey = call.getString("publishableKey"), !publishableKey.isEmpty else {
            call.reject("publishableKey is required")
            return
        }
        guard let urlString = call.getString("sessionUrl"), let sessionUrl = URL(string: urlString),
              sessionUrl.scheme == "https" else {
            call.reject("sessionUrl is required")
            return
        }
        let title = call.getString("title") ?? "受取設定の入力"

        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            guard self.pendingCall == nil else {
                call.reject("already open")
                return
            }
            guard let presenter = self.bridge?.viewController else {
                call.reject("no view controller")
                return
            }
            STPAPIClient.shared.publishableKey = publishableKey
            let webView = self.bridge?.webView

            let manager = EmbeddedComponentManager(
                appearance: Self.appearance(),
                fetchClientSecret: {
                    await Self.fetchClientSecret(url: sessionUrl, webView: webView)
                }
            )
            var options = AccountCollectionOptions()
            options.fields = .currentlyDue
            let controller = manager.createAccountOnboardingController(collectionOptions: options)
            controller.delegate = self
            controller.title = title

            self.manager = manager
            self.controller = controller
            self.pendingCall = call
            controller.present(from: presenter)
        }
    }

    /// 入力が終わったのに Stripe の画面が先へ進まない（くるくるのまま）ときに、ウェブ側から閉じる。
    /// 閉じると accountOnboardingDidExit が呼ばれ、open の返事が返る。
    @objc func close(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.pendingCall != nil,
                  let presented = self.bridge?.viewController?.presentedViewController else {
                call.resolve(["closed": false])
                return
            }
            presented.dismiss(animated: true) {
                // 念のため（Stripe の部品が閉じたことを知らせなかったとき）
                self.finish(loadFailed: false)
                call.resolve(["closed": true])
            }
        }
    }

    // MARK: - AccountOnboardingControllerDelegate

    public func accountOnboardingDidExit(_ accountOnboarding: AccountOnboardingController) {
        finish(loadFailed: false)
    }

    public func accountOnboarding(_ accountOnboarding: AccountOnboardingController, didFailLoadWithError error: Error) {
        // 読み込めないときは閉じて、ウェブ側で Stripe の画面に切りかえてもらう（何度呼ばれても1回だけ返す）
        guard pendingCall != nil else { return }
        let presenter = bridge?.viewController
        if let presented = presenter?.presentedViewController {
            presented.dismiss(animated: true) { [weak self] in
                self?.finish(loadFailed: true, message: error.localizedDescription)
            }
        } else {
            finish(loadFailed: true, message: error.localizedDescription)
        }
    }

    private func finish(loadFailed: Bool, message: String? = nil) {
        guard let call = pendingCall else { return }
        pendingCall = nil
        controller = nil
        manager = nil
        var result: [String: Any] = ["loadFailed": loadFailed]
        if let message = message { result["message"] = message }
        call.resolve(result)
    }

    // MARK: - 鍵の受け取り

    /// アプリの画面（WKWebView）のログインの cookie を付けて、MachiGlyph の API から Account Session の鍵を受け取る
    @MainActor
    private static func fetchClientSecret(url: URL, webView: WKWebView?) async -> String? {
        guard let store = webView?.configuration.websiteDataStore.httpCookieStore else { return nil }
        let host = url.host ?? ""
        let cookies = await store.allCookies().filter { cookie in
            let domain = cookie.domain.hasPrefix(".") ? String(cookie.domain.dropFirst()) : cookie.domain
            return host == domain || host.hasSuffix("." + domain)
        }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.httpShouldHandleCookies = false
        for (key, value) in HTTPCookie.requestHeaderFields(with: cookies) {
            request.setValue(value, forHTTPHeaderField: key)
        }
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { return nil }
            let json = try JSONSerialization.jsonObject(with: data) as? [String: Any]
            return json?["clientSecret"] as? String
        } catch {
            return nil
        }
    }

    // MARK: - 見た目（MachiGlyph の深緑）

    private static func appearance() -> EmbeddedComponentManager.Appearance {
        var appearance = EmbeddedComponentManager.Appearance()
        let green = UIColor(red: 0x17 / 255, green: 0x3f / 255, blue: 0x2c / 255, alpha: 1)
        appearance.colors.primary = green
        appearance.colors.text = UIColor(red: 0x16 / 255, green: 0x38 / 255, blue: 0x28 / 255, alpha: 1)
        appearance.colors.secondaryText = UIColor(red: 0x5f / 255, green: 0x6d / 255, blue: 0x64 / 255, alpha: 1)
        appearance.colors.border = UIColor(red: 0xdf / 255, green: 0xe5 / 255, blue: 0xdf / 255, alpha: 1)
        appearance.colors.background = .white
        appearance.buttonPrimary.colorBackground = green
        appearance.buttonPrimary.colorText = .white
        appearance.cornerRadius.base = 12
        appearance.typography.fontSizeBase = 15
        return appearance
    }
}
