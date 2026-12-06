// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "MachiglyphStripeConnectOnboarding",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "MachiglyphStripeConnectOnboarding",
            targets: ["StripeConnectOnboardingPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0"),
        .package(url: "https://github.com/stripe/stripe-ios-spm", from: "27.0.0")
    ],
    targets: [
        .target(
            name: "StripeConnectOnboardingPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm"),
                .product(name: "StripeConnect", package: "stripe-ios-spm")
            ],
            path: "ios/Sources/StripeConnectOnboardingPlugin")
    ]
)
