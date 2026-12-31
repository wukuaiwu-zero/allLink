import Security
import SwiftUI

private final class BlockRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(
        _ session: URLSession, task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
        completionHandler: @escaping (URLRequest?) -> Void
    ) { completionHandler(nil) }
}

struct Hub {
    private static let session = URLSession(
        configuration: .ephemeral, delegate: BlockRedirects(), delegateQueue: nil)
    let address, token: String
    init(_ address: String, _ token: String) throws {
        guard var c = URLComponents(string: address.clean),
            ["https", "http"].contains(c.scheme?.lowercased()),
            !(c.host ?? "").isEmpty, ["", "/"].contains(c.path), c.user == nil, c.password == nil,
            c.query == nil, c.fragment == nil, (1...65535).contains(c.port ?? 80), c.url != nil
        else {
            throw HomeError("请输入 HTTP 或 HTTPS 中枢根地址")
        }
        c.path = ""
        guard token.count >= 16, token.utf8.allSatisfy({ (33...126).contains($0) }) else {
            throw HomeError("请输入至少 16 位的配对密钥")
        }
        self.address = c.string!
        self.token = token
    }
    func request(_ path: String, _ body: [String: Any]? = nil, _ method: String? = nil) async throws -> Data {
        guard let url = URL(string: address + "/api/" + path) else { throw HomeError("地址无效") }
        var r = URLRequest(url: url, timeoutInterval: path == "chat" || path.hasSuffix("/run") ? 60 : 15)
        r.httpMethod = method ?? (body == nil ? "GET" : "POST")
        if path != "v1/redeem" { r.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
        if let body {
            r.httpBody = try JSONSerialization.data(withJSONObject: body)
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let (data, response) = try await Self.session.data(for: r)
        let code = (response as? HTTPURLResponse)?.statusCode ?? 0
        if [401, 403].contains(code) { throw HomeError("配对密钥不正确") }
        guard (200..<300).contains(code) else {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["detail"] as? String
            throw HomeError(String((msg ?? "中枢请求失败（\(code)）").prefix(160)))
        }
        return data
    }
    static func paired(_ address: String, _ key: String) async throws -> Hub {
        let parts = address.clean.components(separatedBy: "#pair=")
        guard parts.count == 2 else { return try Hub(address, key.clean) }
        guard parts[1].range(of: "^[a-zA-Z0-9_-]{32}$", options: .regularExpression) != nil else {
            throw HomeError("邀请格式不正确")
        }
        let next = try Hub(parts[0], parts[1])
        let reply = try await next.request("v1/redeem", ["code": parts[1]])
        let result = try JSONDecoder().decode([String: String].self, from: reply)
        return try Hub(parts[0], result["token"] ?? "")
    }

    func listen(_ changed: @MainActor () -> Void) async {
        guard var url = URLComponents(string: address) else { return }
        url.scheme = url.scheme?.lowercased() == "https" ? "wss" : "ws"
        url.path = "/ws/v1/changes"
        guard let target = url.url else { return }
        var delay: UInt64 = 1
        while !Task.isCancelled {
            let ws = Self.session.webSocketTask(with: target)
            ws.resume()
            do {
                try await withTaskCancellationHandler {
                    let auth = try JSONEncoder().encode(["token": token])
                    try await ws.send(.string(String(decoding: auth, as: UTF8.self)))
                    while !Task.isCancelled {
                        let msg = try await ws.receive()
                        if case .string(let text) = msg,
                            let json = try? JSONDecoder().decode([String: String].self, from: Data(text.utf8))
                        {
                            delay = 1
                            if json["type"] == "changed" { await changed() }
                        }
                    }
                } onCancel: {
                    ws.cancel(with: .goingAway, reason: nil)
                }
            } catch {
                if Task.isCancelled { return }
                await changed()
            }
            ws.cancel(with: .goingAway, reason: nil)
            try? await Task.sleep(nanoseconds: delay * 1_000_000_000)
            delay = min(30, delay * 2)
        }
    }

    func state() async throws -> Household {
        let data = try await request("v1/state")
        return try JSONDecoder().decode(Household.self, from: data).checked()
    }

    // Store the address and its token together. Never reuse a token for a different server.
    private static var query: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: (Bundle.main.bundleIdentifier ?? "AllLink") + ".native",
            kSecAttrAccount as String: "pairedHub",
        ]
    }
    static func saved() -> Hub? {
        var q = query
        q[kSecReturnData as String] = true
        var value: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &value) == errSecSuccess, let data = value as? Data,
            let args = try? JSONDecoder().decode([String].self, from: data), args.count == 2
        else { return nil }
        return try? Hub(args[0], args[1])
    }
    static func save(_ hub: Hub?) throws {
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else {
            throw HomeError("无法清除旧配对，请检查钥匙串")
        }
        if let hub {
            var q = query
            q[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            q[kSecValueData as String] = try JSONEncoder().encode([hub.address, hub.token])
            guard SecItemAdd(q as CFDictionary, nil) == errSecSuccess else {
                throw HomeError("未保存配对，请检查钥匙串权限或取消记住密钥")
            }
        }
    }
}

enum SectionID: String, CaseIterable, Identifiable {
    case home = "我的家"
    case scenes = "场景"
    case assistant = "管家"
    case events = "动态"
    case settings = "设置"
    var id: String { rawValue }
    var icon: String {
        switch self {
        case .home: return "house.fill"
        case .scenes: return "square.stack.3d.up.fill"
        case .assistant: return "sparkles"
        case .events: return "bell.fill"
        case .settings: return "gearshape.fill"
        }
    }
}
enum Sheet: Identifiable {
    case pair
    case device(String)
    case edit(Routine)
    case scan
    var id: String {
        switch self {
        case .pair: return "pair"
        case .device(let id): return "device" + id
        case .edit(let scene): return "scene" + scene.id
        case .scan: return "scan"
        }
    }
}

@MainActor final class Home: ObservableObject {
    @Published var page = SectionID.home
    @Published var sheet: Sheet?
    @Published var filter = ""
    @Published var active = ""
    @Published var busy = false
    @Published var error = ""
    @Published var note = ""
    @Published var messages = [String]()
    @Published var devicesFound = [[String: Any]]()
    @Published private(set) var hub: Hub?
    @Published private(set) var data: Household
    @Published private(set) var localPlan = Plan.example
    @Published private(set) var sharedPlan: Plan?
    @Published var preferLocal = false
    var plan: Plan { preferLocal ? localPlan : sharedPlan ?? localPlan }
    var owner: Bool { (data.role ?? "owner") == "owner" }
    var usingShared: Bool { !preferLocal && sharedPlan != nil }
    var placements: [Placement] {
        if usingShared { return data.layout?.bindings.filter { data.device($0.id) != nil } ?? [] }
        guard plan.sample, data.mode == "mock", ready else { return [] }
        return data.devices.compactMap { d in
            guard let a = d.pose, a.count == 4, let key = d.product?.key,
                plan.rooms.contains(where: { $0.name == d.room && $0.contains([a[0], a[1]]) })
            else { return nil }
            return Placement(
                entity_id: d.id, model: key, room_id: d.room, x: a[0], z: a[1], base: a[2], yaw: a[3])
        }
    }
    func chooseLocal(_ value: Bool) {
        preferLocal = value
        planRevision = UUID()
        focus = ""
        filter = ""
    }
    func shareLocal() async throws {
        guard let hub, let scan = localPlan.source, let rev = data.layout_revision, owner else { return }
        let layout = SharedLayout(survey: scan, bindings: [])
        _ = try await hub.request("v1/layout", ["revision": rev, "layout": layout.json], "PUT")
        chooseLocal(false)
        await refresh()
        if ready { tell("已共享本机户型") }
    }
    func apply(_ snapshot: Household, force: Bool = false) {
        let changed =
            force || data.layout_revision != snapshot.layout_revision
            || data.layout?.bindings != snapshot.layout?.bindings || !ready
        data = snapshot
        if changed {
            sharedPlan = snapshot.layout.flatMap { try? Plan.from($0.survey) }
            chooseLocal(force ? false : preferLocal)
        }
    }
    @Published var connectionID = UUID()
    @Published var planRevision = UUID()
    @Published var focus = ""
    @Published var mode: Int { didSet { defaults.set(mode, forKey: "spaceMode") } }
    let defaults: UserDefaults
    private let sample: Household
    private let testing: Bool
    private var toast: Task<Void, Never>?

    init(testing: Bool = false) {
        self.testing = testing
        let prefs = testing ? UserDefaults(suiteName: "AllLink.tests." + UUID().uuidString)! : .standard
        defaults = prefs
        let demo = try! Data(contentsOf: Bundle.main.url(forResource: "demo", withExtension: "json")!)
        sample = try! JSONDecoder().decode(Household.self, from: demo).checked()
        data =
            (try? JSONDecoder().decode(Household.self, from: prefs.data(forKey: "native-demo") ?? Data())
                .checked())
            ?? sample
        mode = prefs.integer(forKey: "spaceMode")
        data.migrate(sample)
        if !testing && prefs.bool(forKey: "restoreHub") {
            hub = Hub.saved()
            if hub != nil { error = "正在连接中枢…" } else { note = "请重新配对中枢" }
        }
        if let saved = prefs.data(forKey: "native-plan"), let model = try? Plan.decode(saved) {
            localPlan = model
        }
        #if os(iOS)
            if let key = prefs.string(forKey: "home-project"), UUID(uuidString: key) != nil,
                let url = try? ScanPackage.library().appendingPathComponent(key).appendingPathComponent(
                    "scan.json"),
                let project = try? Plan.load(url)
            {
                localPlan = project
            }
        #endif
    }

    var ready: Bool { error.isEmpty }
    var writable: Bool { ready && data.read_only != true }
    var status: String {
        if hub == nil { return "体验家庭" }
        if !ready { return "未连接" }
        return data.read_only == true ? "只读接入" : data.mode == "mock" ? "模拟中枢" : "中枢在线"
    }
    func tell(_ text: String) {
        toast?.cancel()
        note = text
        toast = Task {
            try? await Task.sleep(nanoseconds: 3_000_000_000)
            if !Task.isCancelled { note = "" }
        }
    }
    func task(_ action: @escaping @MainActor () async throws -> Void) {
        guard !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            do { try await action() } catch { tell(error.localizedDescription) }
        }
    }
    func showPlan(_ model: Plan, open: Bool = true) {
        localPlan = model
        preferLocal = true
        planRevision = UUID()
        focus = ""
        filter = ""
        if open {
            page = .home
            mode = 2
        }
    }
    func importPlan(_ url: URL) {
        task {
            let model = try await Task.detached(priority: .userInitiated) {
                let access = url.startAccessingSecurityScopedResource()
                defer { if access { url.stopAccessingSecurityScopedResource() } }
                return try Plan.load(url)
            }.value
            self.defaults.set(try JSONEncoder().encode(model), forKey: "native-plan")
            self.defaults.removeObject(forKey: "home-project")
            self.showPlan(model)
        }
    }
    func useExample() {
        defaults.removeObject(forKey: "home-project")
        defaults.removeObject(forKey: "native-plan")
        showPlan(.example)
    }
    private func resetUI() {
        error = ""
        active = ""
        filter = ""
        focus = ""
        sheet = nil
        messages = []
        devicesFound = []
        page = .home
    }
    func pair(_ address: String, _ key: String, _ remember: Bool) async throws {
        let next = try await Hub.paired(address, key)
        let snapshot = try await next.state()
        if !testing {
            if remember || defaults.bool(forKey: "restoreHub") { try Hub.save(remember ? next : nil) }
            defaults.set(remember, forKey: "restoreHub")
        }
        hub = next
        apply(snapshot, force: true)
        connectionID = UUID()
        resetUI()
        tell(status)
    }
    func disconnect(reset: Bool = false) {
        guard !busy else { return }
        if defaults.bool(forKey: "restoreHub") && !testing {
            do { try Hub.save(nil) } catch {
                tell(error.localizedDescription)
                return
            }
        }
        defaults.removeObject(forKey: "restoreHub")
        hub = nil
        sharedPlan = nil
        chooseLocal(false)
        connectionID = UUID()
        if reset { defaults.removeObject(forKey: "native-demo") }
        data =
            (try? JSONDecoder().decode(Household.self, from: defaults.data(forKey: "native-demo") ?? Data())
                .checked()) ?? sample
        data.migrate(sample)
        resetUI()
    }
    func refresh() async {
        guard let hub else {
            tell("体验家庭已刷新")
            return
        }
        do {
            apply(try await hub.state())
            error = ""
            if !data.rooms.contains(filter) { filter = "" }
        } catch {
            sharedPlan = nil
            self.error = error.localizedDescription
            active = ""
            sheet = nil
        }
    }
    func change(
        _ path: String, body: [String: Any]? = nil, method: String = "POST",
        message: String, scene: String = "", update: (inout Household) throws -> Void
    ) async throws {
        guard writable || (ready && path == "v1/room") else { throw HomeError("当前无法控制设备") }
        active = ""
        var status = message
        if let hub {
            let reply: [String: Any]
            do {
                let result = try await hub.request(path, body, method)
                guard let object = try JSONSerialization.jsonObject(with: result) as? [String: Any] else {
                    throw HomeError("中枢响应无效")
                }
                reply = object
            } catch {
                await refresh()
                if error is URLError { throw HomeError("操作结果未确认，请先刷新核对") }
                throw error
            }
            await refresh()
            status = reply["message"] as? String ?? reply["reply"] as? String ?? message
            if reply["ok"] as? Bool == false { throw HomeError(reply["message"] as? String ?? "操作失败，请检查设备") }
            if !ready || (reply["pending"] as? [Any])?.isEmpty == false {
                status = "状态待确认，请稍后刷新"
            } else {
                active = scene
            }
        } else {
            var copy = data
            try update(&copy)
            copy.events.insert(
                Event(at: ISO8601DateFormatter().string(from: Date()), message: message, ok: true), at: 0)
            copy.events = Array(copy.events.prefix(100))
            defaults.set(try JSONEncoder().encode(copy), forKey: "native-demo")
            data = copy
            active = scene
        }
        sheet = nil
        if page == .assistant { messages.append("管家 · " + status) }
        tell(status)
    }
    func send(_ cmd: Action) async throws {
        guard let d = data.device(cmd.entity_id) else { throw HomeError("找不到设备") }
        try d.validate(cmd)
        try await change("smart-home/command", body: cmd.json, message: d.name + " · " + cmd.summary) {
            try $0.perform([cmd])
        }
    }
    func assign(_ id: String, _ room: String) async throws {
        let name = room.clean.isEmpty ? "未分配" : room.clean
        guard name.count <= 24 else { throw HomeError("房间名过长") }
        try await change(
            "v1/room", body: ["entity_id": id, "room": name], method: "PUT", message: "移至" + name
        ) {
            copy in
            if let i = copy.devices.firstIndex(where: { $0.id == id }) { copy.devices[i].room = name }
        }
        filter = ""
        focus = ""
    }
    func run(_ s: Routine) async throws {
        guard !s.id.isEmpty, data.scenes.contains(where: { $0.id == s.id && $0.actions == s.actions }) else {
            throw HomeError("场景已变更，请重新确认")
        }
        try await change("v1/scenes/" + s.id + "/run", body: [:], message: "执行场景 · " + s.name, scene: s.id) {
            try $0.perform(s.actions)
        }
    }
    func edit(_ s: Routine, delete: Bool = false) async throws {
        if !delete {
            guard (1...32).contains(s.name.clean.count), (1...32).contains(s.actions.count),
                Set(s.actions.map(\.entity_id)).count == s.actions.count,
                s.time.isEmpty
                    || s.time.range(of: #"^([01]\d|2[0-3]):[0-5]\d$"#, options: .regularExpression) != nil
            else { throw HomeError("请输入场景名，选择 1 至 32 个设备，时间格式为 HH:mm") }
            for cmd in s.actions {
                guard let d = data.device(cmd.entity_id) else { throw HomeError("设备已移除") }
                try d.validate(cmd, requireOnline: false)
            }
        }
        let path = "v1/scenes" + (s.id.isEmpty ? "" : "/" + s.id)
        try await change(
            path, body: delete ? nil : s.payload, method: delete ? "DELETE" : s.id.isEmpty ? "POST" : "PUT",
            message: (delete ? "删除场景 · " : "保存场景 · ") + s.name
        ) { copy in
            if let i = copy.scenes.firstIndex(where: { $0.id == s.id }) {
                if delete { copy.scenes.remove(at: i) } else { copy.scenes[i] = s }
            } else if !delete {
                var added = s
                added.id = UUID().uuidString
                copy.scenes.append(added)
            }
        }
    }
    func discover() async throws {
        guard let hub else { return }
        var found = [[String: Any]]()
        var failed = false
        for path in ["computers", "homepod/discover"] {
            do {
                let result = try await hub.request(path)
                let json = try JSONSerialization.jsonObject(with: result) as? [String: Any]
                found += json?["devices"] as? [[String: Any]] ?? []
            } catch { failed = true }
        }
        devicesFound = found
        tell(failed ? "部分设备发现失败" : "发现 \(found.count) 台设备")
    }
    func external(_ path: String, _ body: [String: Any]) async throws {
        guard hub != nil, writable else { throw HomeError("请先连接可控制的中枢") }
        try await change(path, body: body, message: "指令已提交") { _ in }
    }
}
