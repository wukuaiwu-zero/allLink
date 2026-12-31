import RealityKit
import SwiftUI

@MainActor @main struct Smoke {
    static func main() async throws {
        let env = ProcessInfo.processInfo.environment
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        app.finishLaunching()
        let home = Home(testing: true)
        guard home.data.devices.count == 10, let movie = home.data.scenes.first(where: { $0.id == "movie" }) else {
            throw HomeError("Missing demo")
        }
        let view = NSHostingView(rootView: Dashboard().environmentObject(home))
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1200, height: 880), styleMask: [.titled, .resizable],
            backing: .buffered, defer: false)
        window.contentView = view
        window.center()
        window.isReleasedWhenClosed = false
        window.orderBack(nil)
        func screenshot(_ file: String) async throws {
            try await Task.sleep(nanoseconds: 650_000_000)
            view.layoutSubtreeIfNeeded()
            guard let rep = view.bitmapImageRepForCachingDisplay(in: view.bounds) else {
                throw HomeError("Missing bitmap")
            }
            view.cacheDisplay(in: view.bounds, to: rep)
            try rep.representation(using: .png, properties: [:])!.write(
                to: URL(fileURLWithPath: "build/mac-test/" + file + ".png"))
        }
        try await screenshot("home")
        try await home.run(movie)
        precondition(home.data.device("light.living_room_main")?.attributes.brightness == 15)
        precondition(home.data.device("switch.tv")?.on == true && home.data.device("cover.curtain")?.on == false)
        precondition(home.data.events.count == 1)
        try await home.send(home.data.parse("客厅主灯调到35%"))
        precondition(home.data.device("light.living_room_main")?.attributes.brightness == 35)
        try await home.assign("switch.tv", "书房")
        precondition(home.data.device("switch.tv")?.room == "书房")
        var s = Routine(name: "测试", actions: [try home.data.parse("打开循环扇")])
        try await home.edit(s)
        s = home.data.scenes.last!
        try await home.run(s)
        precondition(home.data.device("fan.study")?.on == true)
        try await home.edit(s, delete: true)
        precondition(home.data.scenes.count == 4)
        home.disconnect(reset: true)
        home.note = ""
        home.mode = 1
        try await screenshot("plan")
        if env["CHECK_METAL"] == "1" {
            home.mode = 2
            try await Task.sleep(nanoseconds: 1_500_000_000)
            func find(_ v: NSView) -> ARView? {
                if let ar = v as? ARView { return ar }
                for child in v.subviews { if let ar = find(child) { return ar } }
                return nil
            }
            guard let ar = find(view) else { throw HomeError("Missing 3D view") }
            let picker = FloorPicker()
            picker.view = ar
            for room in home.plan.rooms {
                let p = room.center - home.plan.center
                guard let projected = ar.project([p.x, 0, p.y]),
                    picker.pick(projected, in: home.plan)?.id == room.id
                else {
                    throw HomeError("3D room selection failed")
                }
            }
            print("PASS 3D room selection")
            let snapshot: NSImage? = await withCheckedContinuation { result in
                ar.snapshot(saveToHDR: false) { result.resume(returning: $0) }
            }
            guard let data = snapshot?.tiffRepresentation, let bitmap = NSBitmapImageRep(data: data) else {
                throw HomeError("No 3D snapshot")
            }
            try bitmap.representation(using: .png, properties: [:])!.write(
                to: URL(fileURLWithPath: "build/mac-test/3d.png"))
            home.mode = 0
        }
        for page in SectionID.allCases.dropFirst() {
            home.page = page
            try await Task.sleep(nanoseconds: 140_000_000)
            view.layoutSubtreeIfNeeded()
        }
        if let address = env["TEST_HUB"], let key = env["TEST_TOKEN"] {
            let hub = try Hub(address, key)
            let snapshot = try await hub.state()
            guard snapshot.mode == "mock", let scene = snapshot.scenes.first(where: { $0.id == "movie" }),
                address.hasPrefix("http://127.0.0.1:")
            else { throw HomeError("Only a local mock hub can be tested") }
            try await home.pair(address, key, false)
            try await home.run(scene)
            try await home.send(home.data.parse("客厅主灯调到35%"))
            precondition(home.data.device("light.living_room_main")?.attributes.brightness == 35)
            precondition(home.data.device("switch.tv")?.on == true)
            print("PASS local mock pairing, scene and device control")
            home.disconnect()
        }
        window.orderOut(nil)
        print("PASS SwiftUI, 10 devices, actions, scene editing, room assignment and 2D plan")
    }
}
