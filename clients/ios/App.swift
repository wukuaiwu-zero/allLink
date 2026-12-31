import SwiftUI
import UIKit

@main final class App: UIResponder, UIApplicationDelegate {
    func application(
        _ application: UIApplication, configurationForConnecting session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: "AllLink", sessionRole: session.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(
        _ scene: UIScene, willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard let windowScene = scene as? UIWindowScene else { return }
        #if targetEnvironment(simulator)
            let testing = ProcessInfo.processInfo.environment["ALLLINK_SMOKE"] == "1"
        #else
            let testing = false
        #endif
        let home = Home(testing: testing)
        let window = UIWindow(windowScene: windowScene)
        window.rootViewController = UIHostingController(rootView: Dashboard().environmentObject(home))
        self.window = window
        window.makeKeyAndVisible()
        #if targetEnvironment(simulator)
            if testing { Task { await self.smoke(home) } }
        #endif
    }

    #if targetEnvironment(simulator)
        private func smoke(_ home: Home) async {
            let directory = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            let result = directory.appendingPathComponent("alllink-smoke.txt")
            do {
                try await Task.sleep(nanoseconds: 800_000_000)
                guard home.data.devices.count == 10, let movie = home.data.scenes.first(where: { $0.id == "movie" })
                else { throw HomeError("Missing scene") }
                try await home.run(movie)
                guard home.data.device("light.living_room_main")?.attributes.brightness == 15,
                    home.data.device("cover.curtain")?.on == false, home.data.device("switch.tv")?.on == true,
                    home.data.events.count == 1
                else { throw HomeError("Incorrect movie scene") }
                home.page = .settings
                home.sheet = .scan
                try await Task.sleep(nanoseconds: 1_600_000_000)
                func library(_ vc: UIViewController?) -> Bool {
                    guard let vc else { return false }
                    if vc is ScanLibrary && vc.viewIfLoaded?.window != nil { return true }
                    return vc.children.contains(where: { library($0) }) || library(vc.presentedViewController)
                }
                guard library(window?.rootViewController) else { throw HomeError("Scan library did not open") }
                home.sheet = nil
                home.page = .home
                home.note = ""
                try await Task.sleep(nanoseconds: 900_000_000)
                try "PASS\n".write(to: result, atomically: true, encoding: .utf8)
            } catch { try? error.localizedDescription.write(to: result, atomically: true, encoding: .utf8) }
        }
    #endif
}

struct ScanSheet: UIViewControllerRepresentable {
    let home: Home
    func makeUIViewController(context: Context) -> UINavigationController {
        let library = ScanLibrary(style: .insetGrouped)
        library.done = { [weak home] in home?.sheet = nil }
        library.selection = { [weak home] id in
            guard let home else { return }
            guard let id else {
                home.useExample()
                return
            }
            do {
                guard UUID(uuidString: id) != nil else { throw HomeError("无效的扫描项目") }
                let url = try ScanPackage.library().appendingPathComponent(id).appendingPathComponent("scan.json")
                let plan = try Plan.load(url)
                home.defaults.set(id, forKey: "home-project")
                home.defaults.removeObject(forKey: "native-plan")
                home.showPlan(plan)
                home.sheet = nil
            } catch { home.tell(error.localizedDescription) }
        }
        return UINavigationController(rootViewController: library)
    }
    func updateUIViewController(_ controller: UINavigationController, context: Context) {}
}
