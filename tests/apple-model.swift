import Foundation

@main struct ModelTest {
    static func main() throws {
        let args = CommandLine.arguments.dropFirst()
        let sample = try Data(contentsOf: URL(fileURLWithPath: "clients/shared/demo.json"))
        var h = try JSONDecoder().decode(Household.self, from: sample).checked()
        precondition(h.devices.count == 24)
        precondition(h.devices.compactMap(\.product).count == 24)
        precondition(h.device("vacuum.s20")?.capabilities.isEmpty == true)
        let movie = h.scenes.first { $0.id == "movie" }!
        try h.perform(movie.actions)
        precondition(h.device("light.living_room_main")?.attributes.brightness == 15)
        precondition(h.device("switch.tv")?.on == true)
        precondition(h.device("cover.curtain")?.on == false)
        let command = try h.parse("客厅主灯调到35%")
        try h.perform([command])
        precondition((try? h.parse("客厅主灯调到101%")) == nil)
        precondition((try? h.parse("打开循环扇再关闭电视")) == nil)
        precondition((try? h.perform(movie.actions + [Action(entity_id: "missing", action: "turn_on")])) == nil)
        precondition(h.device(command.entity_id)?.attributes.brightness == 35)
        let mode = try h.parse("中央空调切换到制热")
        precondition(mode.value == .text("heat"))
        let samplePlan = try Plan.example.checked()
        precondition(samplePlan.rooms.count == 3 && samplePlan.rooms[0].wallSpans(samplePlan.openings).count > 4)
        let corner = Area(
            id: "c", name: "c", points: [[0, 0], [0, 2], [1, 2], [1, 1], [2, 1], [2, 0]], openings: [], objects: [])
        precondition(corner.triangles.count == 12 && corner.metres == 3 && !corner.contains([1.5, 1.5]))
        for file in args {
            let plan = try Plan.load(URL(fileURLWithPath: file))
            let encoded = try JSONEncoder().encode(plan)
            let copy = try Plan.decode(encoded)
            precondition(copy.rooms.count == 2 && !String(decoding: encoded, as: UTF8.self).contains("photo-001"))
            let shared = SharedLayout(survey: copy.source!, bindings: [])
            let sharedData = try JSONEncoder().encode(shared)
            precondition(!String(decoding: sharedData, as: UTF8.self).contains("photos"))
            let received = try JSONDecoder().decode(SharedLayout.self, from: sharedData)
            let imported = try Plan.from(received.survey)
            precondition(imported.summary == copy.summary)
            print("PASS", file, copy.summary)
        }
        print("PASS scenes, validation, atomic actions, floor geometry, import")
    }
}
