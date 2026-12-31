import Foundation

struct HomeError: LocalizedError {
    let errorDescription: String?
    init(_ text: String) { errorDescription = text }
}

extension String {
    var clean: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
extension Double {
    var label: String { formatted(.number.precision(.fractionLength(0...2))) }
}

let operationNames = [
    "turn_on": "开启", "turn_off": "关闭", "open_cover": "打开", "close_cover": "合上",
    "stop_cover": "停止", "set_position": "开合", "set_brightness": "亮度", "set_hvac_mode": "模式",
    "set_temperature": "温度", "set_color_temp": "色温",
]
let modes = [
    "cool": "制冷", "heat": "制热", "auto": "自动", "fan_only": "送风", "dry": "除湿", "heat_cool": "冷暖", "off": "关闭",
]

enum Parameter: Codable, Equatable {
    case number(Double)
    case text(String)
    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let n = try? c.decode(Double.self) {
            self = .number(n)
        } else {
            self = .text(try c.decode(String.self))
        }
    }
    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .number(let n): try c.encode(n)
        case .text(let t): try c.encode(t)
        }
    }
}

struct Action: Codable, Equatable {
    var entity_id: String
    var action: String
    var value: Parameter?
    var summary: String {
        let name = operationNames[action] ?? action
        switch value {
        case .number(let n):
            return name + " " + n.label
                + (action == "set_temperature" ? "°" : action == "set_color_temp" ? " K" : "%")
        case .text(let t): return modes[t] ?? t
        case nil: return name
        }
    }
}

struct Routine: Codable, Identifiable {
    var id = ""
    var name = ""
    var icon = "layers-3"
    var actions: [Action] = []
    var time = ""
    var symbol: String {
        [
            "house": "house.fill", "moon": "moon.stars.fill", "clapperboard": "film.fill",
            "door-open": "door.left.hand.open",
            "sun": "sun.max.fill", "heart": "heart.fill", "coffee": "cup.and.saucer.fill",
        ][icon] ?? "square.stack.3d.up.fill"
    }
    var payload: [String: Any] {
        ["name": name.clean, "icon": icon, "actions": actions.map(\.json), "time": time]
    }
}

extension Encodable {
    var json: [String: Any] {
        guard let data = try? JSONEncoder().encode(self),
            let value = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { return [:] }
        return value
    }
}

struct Device: Codable, Identifiable {
    let entity_id, name, domain: String
    var state, room: String
    struct Product: Codable {
        let key, brand, model, spec, source: String
        let mm: [Double]
    }
    var product: Product?
    var pose: [Float]?
    struct Attributes: Codable {
        var brightness, current_position, current_temperature, temperature, color_temp_kelvin: Double?
        var min_temp, max_temp, target_temp_step, min_color_temp_kelvin, max_color_temp_kelvin: Double?
        var hvac_modes: [String]?
        var unit_of_measurement, device_class, hvac_mode: String?
    }
    var attributes: Attributes
    let capabilities: [String]
    var id: String { entity_id }
    var online: Bool { domain == "scene" || !["unknown", "unavailable"].contains(state) }
    var on: Bool { online && !["off", "idle", "closed", "standby"].contains(state) }
    var toggle: Action? {
        let op =
            domain == "cover"
            ? (on ? "close_cover" : "open_cover") : (on && domain != "scene" ? "turn_off" : "turn_on")
        return capabilities.contains(op) ? Action(entity_id: id, action: op) : nil
    }
    var symbol: String {
        switch domain {
        case "light": return on ? "lightbulb.fill" : "lightbulb"
        case "fan": return "fan.fill"
        case "cover": return "blinds.vertical.closed"
        case "climate": return "snowflake"
        case "sensor": return attributes.device_class == "humidity" ? "humidity.fill" : "thermometer.medium"
        case "binary_sensor": return "sensor.fill"
        case "scene": return "play.circle"
        default: return name.contains("电视") ? "tv" : "power"
        }
    }
    var detail: String {
        if !online { return "离线" }
        let a = attributes
        if domain == "sensor" { return state + (a.unit_of_measurement ?? "") }
        if domain == "binary_sensor" {
            switch a.device_class {
            case "connectivity": return on ? "已联网" : "未联网"
            case "moisture": return on ? "检测到水" : "干燥"
            case "window", "door", "opening": return on ? "已打开" : "已关闭"
            default: return on ? "已触发" : "未触发"
            }
        }
        if domain == "lock" { return ["locked": "已上锁", "unlocked": "未上锁"][state] ?? state }
        if domain == "vacuum" { return state == "docked" ? "充电座待机" : state }
        if domain == "camera" { return state == "idle" ? "待机" : state }
        if domain == "media_player" { return state == "playing" ? "播放中" : state }
        if domain == "scene" { return "执行场景" }
        if !on { return "已关闭" }
        if let n = a.brightness { return "亮度 \(n.label)%" }
        if let n = a.current_position { return "开合 \(n.label)%" }
        if let n = a.temperature { return (modes[state] ?? "设定") + " \(n.label)°" }
        return "已开启"
    }

    struct Level {
        let range: ClosedRange<Double>, step, value: Double
        init(_ min: Double, _ max: Double, _ step: Double, _ value: Double) {
            range = min...max
            self.step = step
            self.value = Swift.max(min, Swift.min(max, value))
        }
    }
    func level(_ op: String) -> Level? {
        let a = attributes
        switch op {
        case "set_temperature":
            let lo = a.min_temp ?? 16
            let hi = a.max_temp ?? 30
            let step = a.target_temp_step ?? 1
            guard lo < hi, step > 0, (hi - lo) / step < 100000 else { return nil }
            return Level(lo, hi, step, a.temperature ?? 25)
        case "set_color_temp":
            guard let lo = a.min_color_temp_kelvin, let hi = a.max_color_temp_kelvin, lo > 0, hi > lo,
                hi < 100000
            else { return nil }
            return Level(lo, hi, 1, a.color_temp_kelvin ?? 4000)
        case "set_brightness": return Level(0, 100, 1, a.brightness ?? 80)
        case "set_position": return Level(0, 100, 1, a.current_position ?? 100)
        default: return nil
        }
    }
    func command(_ op: String) -> Action {
        var cmd = Action(entity_id: id, action: op)
        if let level = level(op) { cmd.value = .number(level.value) }
        if op == "set_hvac_mode" { cmd.value = .text(attributes.hvac_modes?.first ?? "") }
        return cmd
    }
    func validate(_ cmd: Action, requireOnline: Bool = true) throws {
        guard cmd.entity_id == id, capabilities.contains(cmd.action), operationNames[cmd.action] != nil,
            !requireOnline || online
        else { throw HomeError(name + " 暂不支持此操作") }
        if let level = level(cmd.action) {
            guard case .number(let n) = cmd.value, level.range.contains(n),
                abs(((n - level.range.lowerBound) / level.step).remainder(dividingBy: 1)) < 1e-5
            else { throw HomeError("请检查数值范围和步长") }
        } else if cmd.action == "set_hvac_mode" {
            guard case .text(let t) = cmd.value, attributes.hvac_modes?.contains(t) == true else {
                throw HomeError("不支持该空调模式")
            }
        } else if cmd.value != nil || cmd.action.hasPrefix("set_") {
            throw HomeError("参数不正确")
        }
    }
    mutating func apply(_ cmd: Action) throws {
        try validate(cmd)
        switch (cmd.action, cmd.value) {
        case ("turn_on", _):
            state =
                domain == "climate"
                ? (attributes.hvac_mode == "off" ? "cool" : attributes.hvac_mode ?? "cool") : "on"
            if attributes.brightness == 0 { attributes.brightness = 80 }
        case ("turn_off", _): state = "off"
        case ("open_cover", _):
            state = "open"
            attributes.current_position = 100
        case ("close_cover", _):
            state = "closed"
            attributes.current_position = 0
        case ("set_position", .number(let n)):
            state = n == 0 ? "closed" : "open"
            attributes.current_position = n
        case ("set_brightness", .number(let n)):
            state = n == 0 ? "off" : "on"
            attributes.brightness = n
        case ("set_color_temp", .number(let n)):
            state = "on"
            attributes.color_temp_kelvin = n
        case ("set_temperature", .number(let n)): attributes.temperature = n
        case ("set_hvac_mode", .text(let t)):
            state = t
            attributes.hvac_mode = t
        default: break
        }
    }
}

struct Event: Codable {
    let at, message: String
    let ok: Bool
    var date: String {
        let f = ISO8601DateFormatter()
        f.formatOptions.insert(.withFractionalSeconds)
        let d = f.date(from: at) ?? ISO8601DateFormatter().date(from: at)
        return d?.formatted(date: .abbreviated, time: .shortened) ?? at
    }
}

struct Placement: Codable, Identifiable, Equatable {
    let entity_id, model, room_id: String
    let x, z, base, yaw: Float
    var point: Point { [x, z] }
    var displayBase: Float {
        ["ac", "curtain", "radar", "camera", "panel", "meter", "contact", "lock"].contains(model)
            ? min(base, 0.76) : base
    }
    var id: String { entity_id }
}
struct SharedLayout: Codable {
    let survey: Plan.Scan
    let bindings: [Placement]
}
struct Household: Codable {
    var role: String?
    var layout_revision: Int?
    var layout: SharedLayout?
    mutating func migrate(_ template: Household) {
        for d in template.devices {
            if let i = devices.firstIndex(where: { $0.id == d.id }) {
                devices[i].product = d.product
                devices[i].pose = d.pose
            } else {
                devices.append(d)
            }
        }
    }
    var devices: [Device]
    var scenes: [Routine]
    var events: [Event]
    let mode: String
    let llm: Bool
    var read_only: Bool?
    var missing: [String]?
    var timezone: String?
    var rooms: [String] { devices.map(\.room).reduce(into: []) { if !$0.contains($1) { $0.append($1) } } }
    func device(_ id: String) -> Device? { devices.first { $0.id == id } }
    func checked() throws -> Household {
        guard ["mock", "real"].contains(mode), Set(devices.map(\.id)).count == devices.count,
            Set(scenes.map(\.id)).count == scenes.count,
            scenes.allSatisfy({ $0.id.range(of: #"^[a-zA-Z0-9_-]+$"#, options: .regularExpression) != nil })
        else { throw HomeError("中枢数据无效") }
        return self
    }
    mutating func perform(_ cmds: [Action]) throws {
        var next = devices
        for cmd in cmds {
            guard let i = next.firstIndex(where: { $0.id == cmd.entity_id }) else {
                throw HomeError("场景中的设备不存在")
            }
            try next[i].apply(cmd)
        }
        devices = next
    }
    func parse(_ query: String) throws -> Action {
        let q = query.replacingOccurrences(of: " ", with: "")
        let candidates = devices.filter { !$0.name.isEmpty && q.contains($0.name) }
        guard candidates.count == 1, let d = candidates.first else { throw HomeError("请使用一个完整的设备名称或场景名") }
        let rest = q.replacingOccurrences(of: d.name, with: "")
        let cover = d.domain == "cover"
        var cmd: Action
        if ["打开", "开启", "开", "启动"].contains(rest) {
            cmd = d.command(cover ? "open_cover" : "turn_on")
        } else if ["关闭", "关", "关上", "合上"].contains(rest) {
            cmd = d.command(cover ? "close_cover" : "turn_off")
        } else if let mode = modes.first(where: {
            [$0.value, "切换到" + $0.value, "切换为" + $0.value].contains(rest)
        }) {
            cmd = Action(entity_id: d.id, action: "set_hvac_mode", value: .text(mode.key))
        } else {
            let pattern = #"^(亮度|色温|温度|开合)?(调到|调至|设置为|设为)?(-?\d+(?:\.\d+)?)(%|度|°C|K|开)?$"#
            guard let match = rest.firstMatch(of: try Regex(pattern)), let raw = match.output[3].substring,
                let n = Double(raw)
            else { throw HomeError("试试「客厅主灯调到35%」或「打开循环扇」") }
            let op =
                cover
                ? "set_position"
                : d.domain == "climate"
                    ? "set_temperature"
                    : rest.contains("色温") || rest.hasSuffix("K") ? "set_color_temp" : "set_brightness"
            cmd = Action(entity_id: d.id, action: op, value: .number(n))
        }
        try d.validate(cmd)
        return cmd
    }
}
