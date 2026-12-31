import SwiftUI

@main struct AllLinkDesktop: App {
    @StateObject private var home = Home()
    var body: some Scene {
        Window("AllLink", id: "home") {
            Dashboard().environmentObject(home)
        }
        .defaultSize(width: 1200, height: 860)
        .commands {
            CommandMenu("家庭") {
                ForEach(Array(SectionID.allCases.enumerated()), id: \.offset) { i, section in
                    Button(section.rawValue) { home.page = section }
                        .keyboardShortcut(KeyEquivalent(Character(String(i + 1))))
                        .disabled(home.sheet != nil)
                }
                Divider()
                Button("刷新家庭") { home.task { await home.refresh() } }
                    .keyboardShortcut("r").disabled(home.busy || home.sheet != nil)
                Button("连接中枢…") { home.sheet = .pair }
                    .keyboardShortcut("k").disabled(home.busy || home.sheet != nil)
            }
        }
    }
}
