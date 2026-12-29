import AppKit
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var web: WKWebView!
    let file = Bundle.main.url(forResource: "AllLink", withExtension: "html")!

    func applicationDidFinishLaunching(_ notification: Notification) {
        let main = NSMenu()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "退出 AllLink", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = NSMenu(title: "编辑")
        for (name, action, key) in [("撤销", "undo:", "z"), ("剪切", "cut:", "x"), ("拷贝", "copy:", "c"), ("粘贴", "paste:", "v"), ("全选", "selectAll:", "a")] {
            edit.addItem(withTitle: name, action: Selector(action), keyEquivalent: key)
        }
        for section in [appMenu, edit] {
            let item = NSMenuItem()
            main.addItem(item)
            item.submenu = section
        }
        NSApp.mainMenu = main
        let size = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1280, height: 850)
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: min(1220, size.width * 0.94), height: min(860, size.height * 0.91)),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "AllLink"
        window.minSize = NSSize(width: 380, height: 530)
        window.center()
        window.isReleasedWhenClosed = false
        let config = WKWebViewConfiguration()
        #if SMOKE
        config.websiteDataStore = .nonPersistent()
        #endif
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        window.contentView = web
        web.loadFileURL(file, allowingReadAccessTo: file)
        #if !SMOKE
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        #endif
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url == file ? .allow : .cancel)
    }

    #if SMOKE
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        let probeURL = Bundle.main.url(forResource: "native-scene", withExtension: "js")!
        let probe = try! String(contentsOf: probeURL, encoding: .utf8)
        let script = """
        const check =
        \(probe)
        if (check !== 'PASS') throw Error(check);
        if (mockUrl && testKey) {
          const state = await fetch(mockUrl + '/api/v1/state', {headers: {Authorization:'Bearer ' + testKey}});
          if (!state.ok || (await state.json()).mode !== 'mock') throw Error('Expecting local mock hub');
          document.querySelector('[data-do="connect"]').click();
          await new Promise(resolve => setTimeout(resolve, 50));
          const form = document.querySelector('#pair');
          form.elements.url.value = mockUrl;
          form.elements.key.value = testKey;
          form.requestSubmit();
          for (let i=0; i<100 && document.body.hasAttribute('aria-busy'); i++) {
            await new Promise(resolve => setTimeout(resolve, 80));
          }
          if (!document.querySelector('#top').innerText.includes('模拟中枢')) throw Error('pair failed '+document.querySelector('#snack').innerText);
          return 'PASS · scene and mock pairing';
        }
        return 'PASS · 10 devices, movie scene, 15% brightness';
        """
        let env = ProcessInfo.processInfo.environment
        let arguments = ["mockUrl": env["TEST_HUB"] ?? "", "testKey": env["TEST_TOKEN"] ?? ""]
        webView.callAsyncJavaScript(script, arguments: arguments, in: nil, in: .page) { result in
            print(result)
            switch result { case .success: exit(0); case .failure: exit(1) }
        }
    }
    #endif
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

let delegate = AppDelegate()
let application = NSApplication.shared
application.setActivationPolicy(.regular)
application.delegate = delegate
application.run()
