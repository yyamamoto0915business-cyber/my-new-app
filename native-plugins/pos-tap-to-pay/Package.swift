// swift-tools-version: 5.9
import PackageDescription

// Stripe Terminal は 6.x から iOS 16 以上なので、iOS 15 に対応したままの 5.8 を使う（Tap to Pay 自体は実行時に確かめる）
let package = Package(
    name: "MachiglyphPosTapToPay",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "MachiglyphPosTapToPay",
            targets: ["PosTapToPayPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0"),
        .package(url: "https://github.com/stripe/stripe-terminal-ios", exact: "5.8.1")
    ],
    targets: [
        .target(
            name: "PosTapToPayPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm"),
                .product(name: "StripeTerminal", package: "stripe-terminal-ios")
            ],
            path: "ios/Sources/PosTapToPayPlugin")
    ]
)
