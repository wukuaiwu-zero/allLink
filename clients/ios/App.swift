import UIKit
import WebKit

@main
final class App: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: "AllLink", sessionRole: session.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
               options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: windowScene)
        window.rootViewController = HomeController()
        self.window = window
        window.makeKeyAndVisible()
    }
}

final class HomeController: UIViewController, WKNavigationDelegate {
    private let startURL = Bundle.main.url(forResource: "AllLink", withExtension: "html")!
    private lazy var browser: WKWebView = {
        let config = WKWebViewConfiguration()
        let scan = ScanBridge()
        scan.owner = self
        config.userContentController.add(scan, name: "allLinkScan")
        #if targetEnvironment(simulator)
        if isSmokeTest { config.websiteDataStore = .nonPersistent() }
        #endif
        return WKWebView(frame: .zero, configuration: config)
    }()

    #if targetEnvironment(simulator)
    private let isSmokeTest = ProcessInfo.processInfo.environment["ALLLINK_SMOKE"] == "1"
    #endif

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        ScanBridge.displaySelection(in: webView, open: false)
        #if targetEnvironment(simulator)
        guard isSmokeTest, let url = Bundle.main.url(forResource: "native-scene", withExtension: "js"),
              let script = try? String(contentsOf: url, encoding: .utf8) else { return }
        let directory = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let result = directory.appendingPathComponent("alllink-smoke.txt")
        func report(_ message: String) {
            try? (message + "\n").write(to: result, atomically: true, encoding: .utf8)
        }
        webView.evaluateJavaScript(script) { value, error in
            guard value as? String == "PASS" else {
                report(error?.localizedDescription ?? (value as? String) ?? "Missing scene result")
                return
            }
            // Exercise the real Settings → WKWebView → native library path.
            // The simulator must never request a camera.
            let open = """
            document.querySelector('[data-do="go:settings"]').click();
            setTimeout(() => document.querySelector('[data-do="roomScan"]')?.click(), 150);
            """
            webView.evaluateJavaScript(open) { _, error in
                if let error { report(error.localizedDescription); return }
                DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
                    let nav = self.presentedViewController as? UINavigationController
                    guard let library = nav?.topViewController as? ScanLibrary,
                          library.view.window != nil else { report("Scan library did not open"); return }
                    self.dismiss(animated: false) {
                        webView.evaluateJavaScript("document.querySelector('[data-do=\"go:home\"]').click()") { _, _ in
                            report("PASS")
                        }
                    }
                }
            }
        }
        #endif
    }

    override func loadView() {
        view = browser
        browser.navigationDelegate = self
        browser.scrollView.contentInsetAdjustmentBehavior = .never
        browser.scrollView.bounces = false
        browser.loadFileURL(startURL, allowingReadAccessTo: startURL)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(navigationAction.request.url == startURL ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.loadFileURL(startURL, allowingReadAccessTo: startURL)
    }
}
