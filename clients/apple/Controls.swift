import SwiftUI

struct Modal: View {
    @EnvironmentObject var home: Home
    let sheet: Sheet
    var body: some View {
        Group {
            #if os(iOS)
                if case .scan = sheet { ScanSheet(home: home).ignoresSafeArea() } else { editor }
            #else
                editor.frame(width: 490, height: 545)
            #endif
        }.overlay(alignment: .top) { Notice() }.interactiveDismissDisabled(home.busy)
    }
    var editor: some View {
        VStack(spacing: 0) {
            HStack {
                Text(title).font(.title3.bold())
                Spacer()
                if home.busy { ProgressView().controlSize(.small) }
                Button {
                    home.sheet = nil
                } label: {
                    Image(systemName: "xmark.circle.fill").font(.title2).foregroundStyle(.secondary)
                }
                .buttonStyle(.plain).accessibilityLabel("关闭").disabled(home.busy)
            }.padding(20)
            Divider()
            ScrollView {
                VStack(alignment: .leading, spacing: 17) {
                    switch sheet {
                    case .device(let id):
                        if let d = home.data.device(id) { DeviceEditor(device: d) }
                    case .pair: PairEditor()
                    case .edit(let scene): SceneEditor(scene: scene)
                    case .scan: EmptyView()
                    }
                }.frame(maxWidth: .infinity, alignment: .leading).padding(20).textFieldStyle(.roundedBorder)
                    .disabled(home.busy)
            }
        }
    }
    var title: String {
        switch sheet {
        case .device(let id): return home.data.device(id)?.name ?? "设备"
        case .pair: return "连接家庭中枢"
        case .edit(let scene): return scene.id.isEmpty ? "新建场景" : "编辑场景"
        case .scan: return "扫描我的家"
        }
    }
}

struct PairEditor: View {
    @EnvironmentObject var home: Home
    @State private var address = ""
    @State private var token = ""
    @State private var remember = false
    var body: some View {
        Text("填写运行 AllLink 中枢的电脑地址和配对密钥。").foregroundStyle(.secondary)
        TextField("http://192.168.1.10:8000", text: $address)
        SecureField("中枢密钥", text: $token)
        Toggle("在此设备的钥匙串中记住配对", isOn: $remember)
        Text("HTTP 会以明文传输密钥，请仅在可信局域网内使用。").font(.callout).foregroundStyle(.secondary)
        Button("连接") { home.task { try await home.pair(address, token, remember) } }
            .buttonStyle(.borderedProminent).disabled(address.clean.isEmpty || token.clean.isEmpty)
            .keyboardShortcut(.defaultAction)
            .onAppear { address = home.hub?.address ?? "" }
    }
}

struct CommandControl: View {
    let device: Device
    @Binding var cmd: Action
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(device.name).fontWeight(.medium)
                Spacer()
                Picker("动作", selection: Binding(get: { cmd.action }, set: { cmd = device.command($0) })) {
                    ForEach(device.capabilities, id: \.self) { Text(operationNames[$0] ?? $0).tag($0) }
                }.labelsHidden().pickerStyle(.menu).fixedSize()
            }
            if let level = device.level(cmd.action) {
                HStack {
                    Slider(
                        value: Binding(
                            get: {
                                if case .number(let n) = cmd.value {
                                    return min(level.range.upperBound, max(level.range.lowerBound, n))
                                }
                                return level.value
                            }, set: { cmd.value = .number($0) }), in: level.range, step: level.step)
                    Text(cmd.summary).font(.callout.monospacedDigit()).fixedSize()
                }
            } else if cmd.action == "set_hvac_mode" {
                Picker(
                    "空调模式",
                    selection: Binding(
                        get: {
                            if case .text(let s) = cmd.value { return s }
                            return ""
                        }, set: { cmd.value = .text($0) })
                ) {
                    ForEach(device.attributes.hvac_modes ?? [], id: \.self) { Text(modes[$0] ?? $0).tag($0) }
                }.pickerStyle(.menu)
            }
        }
    }
}

struct DeviceEditor: View {
    @EnvironmentObject var home: Home
    let device: Device
    @State var room: String
    @State var cmd: Action
    init(device: Device) {
        self.device = device
        _room = State(initialValue: device.room)
        let op =
            device.capabilities.first(where: { $0.hasPrefix("set_") }) ?? device.toggle?.action ?? device
            .capabilities.first ?? ""
        _cmd = State(initialValue: device.command(op))
    }
    var body: some View {
        Label(device.detail, systemImage: device.symbol).font(.headline)
        if !device.capabilities.isEmpty {
            CommandControl(device: device, cmd: $cmd)
            Button("应用操作") { home.task { try await home.send(cmd) } }.buttonStyle(.borderedProminent)
                .disabled(!device.online || !home.writable)
        }
        Divider()
        Text("所属房间").font(.headline)
        HStack {
            TextField("房间名称", text: $room)
            Menu("选择") {
                ForEach(home.data.rooms, id: \.self) { name in Button(name) { room = name } }
            }.fixedSize()
        }
        Button("保存房间") { home.task { try await home.assign(device.id, room) } }.disabled(
            room == device.room || !home.ready)
        Text(device.id).font(.caption).foregroundStyle(.secondary).textSelection(.enabled)
    }
}

struct SceneEditor: View {
    @EnvironmentObject var home: Home
    @State var scene: Routine
    @State private var deleting = false
    var body: some View {
        TextField("场景名称", text: $scene.name)
        Picker("图标", selection: $scene.icon) {
            ForEach(
                Array(
                    Set([
                        "house", "clapperboard", "moon", "door-open", "sun", "heart", "coffee", "layers-3",
                        scene.icon,
                    ])
                ).sorted(), id: \.self
            ) {
                Image(systemName: Routine(icon: $0).symbol).tag($0)
            }
        }.pickerStyle(.segmented)
        if home.hub != nil {
            TextField("定时 HH:mm，留空不定时", text: $scene.time)
            Text("使用中枢时区  " + (home.data.timezone ?? "")).font(.caption).foregroundStyle(.secondary)
        } else {
            Text("体验家庭支持手动执行，连接中枢后可以设置每天定时。").font(.caption).foregroundStyle(.secondary)
        }
        HStack {
            Text("设备动作").font(.headline)
            Spacer()
            Menu("添加设备") {
                ForEach(
                    home.data.devices.filter { d in
                        !d.capabilities.isEmpty && !scene.actions.contains(where: { $0.entity_id == d.id })
                    }
                ) { d in
                    Button(d.name) { scene.actions.append(d.toggle ?? d.command(d.capabilities[0])) }
                }
            }.fixedSize()
        }
        ForEach($scene.actions, id: \.entity_id) { $cmd in
            HStack {
                if let device = home.data.device(cmd.entity_id) {
                    CommandControl(device: device, cmd: $cmd)
                } else {
                    Text("设备已移除")
                    Spacer()
                }
                Button(role: .destructive) {
                    let id = cmd.entity_id
                    scene.actions.removeAll { $0.entity_id == id }
                } label: {
                    Image(systemName: "minus.circle")
                }.buttonStyle(.borderless).accessibilityLabel("移除动作")
            }
            Divider()
        }
        HStack {
            if !scene.id.isEmpty {
                Button("删除场景", role: .destructive) { deleting = true }
                    .confirmationDialog("确认删除「\(scene.name)」？", isPresented: $deleting, titleVisibility: .visible) {
                        Button("删除", role: .destructive) { home.task { try await home.edit(scene, delete: true) } }
                    }
            }
            Spacer()
            Button("保存场景") { home.task { try await home.edit(scene) } }.buttonStyle(.borderedProminent)
                .disabled(scene.name.clean.isEmpty || scene.actions.isEmpty)
        }
    }
}

struct ScenesPage: View {
    @EnvironmentObject var home: Home
    @Environment(\.colorScheme) var scheme
    var body: some View {
        HStack {
            Text("\(home.data.scenes.count) 个场景").foregroundStyle(.secondary)
            Spacer()
            Button {
                home.sheet = .edit(Routine())
            } label: {
                Label("新建场景", systemImage: "plus")
            }
            .buttonStyle(.borderedProminent)
        }.disabled(home.busy || !home.writable)
        ForEach(home.data.scenes) { s in
            VStack(alignment: .leading, spacing: 13) {
                HStack {
                    Image(systemName: s.symbol).foregroundStyle(s.color).font(.title2)
                    Text(s.name).font(.headline)
                    if !s.time.isEmpty { Label(s.time, systemImage: "clock").font(.caption) }
                    Spacer()
                    Button("编辑") { home.sheet = .edit(s) }.buttonStyle(.borderless)
                    Button("执行") { home.task { try await home.run(s) } }.buttonStyle(.bordered)
                }.disabled(home.busy || !home.writable)
                Text(
                    s.actions.map { (home.data.device($0.entity_id)?.name ?? "未知设备") + " " + $0.summary }.joined(
                        separator: "  ·  ")
                )
                .font(.callout).foregroundStyle(.secondary)
            }.padding(18).panel(scheme == .dark)
        }
    }
}

struct AssistantPage: View {
    @EnvironmentObject var home: Home
    @Environment(\.colorScheme) var scheme
    @State private var query = ""
    @State private var model = false
    @State private var prompt = ""
    @State private var confirm = false
    @State private var execute: (() async throws -> Void)?
    var body: some View {
        VStack(alignment: .leading, spacing: 17) {
            Label("今天想让家里做点什么？", systemImage: "sparkles").font(.title3.bold())
            Text("输入场景名或一条设备指令，核对后再执行。").foregroundStyle(.secondary)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack {
                    ForEach(["客厅主灯调到35%", "打开循环扇", "观影"], id: \.self) { example in
                        Button(example) { query = example }.buttonStyle(.bordered)
                    }
                }
            }
            if home.hub != nil && home.data.llm { Toggle("交给中枢模型处理", isOn: $model) }
            HStack {
                TextField("输入指令", text: $query).textFieldStyle(.roundedBorder)
                    .onSubmit { if home.writable && !home.busy { preview() } }
                Button("预览") { preview() }.buttonStyle(.borderedProminent)
                    .disabled(query.clean.isEmpty || !home.writable || home.busy)
            }
        }.padding(20).panel(scheme == .dark)
            .alert("确认指令", isPresented: $confirm) {
                Button("取消", role: .cancel) { execute = nil }
                Button("执行") {
                    if let execute { home.task { try await execute() } }
                    query = ""
                    execute = nil
                }
            } message: {
                Text(prompt)
            }
        ForEach(home.messages.indices.reversed(), id: \.self) { i in
            Text(home.messages[i]).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading)
                .padding(16).panel(scheme == .dark)
        }
    }
    func preview() {
        let q = query.clean
        guard !q.isEmpty else { return }
        let matches = home.data.scenes.filter { $0.name == q }
        do {
            if model && home.hub != nil && home.data.llm {
                prompt = "将指令和设备信息发送给中枢模型，可能直接操作设备。\n" + q
                execute = { try await home.external("chat", ["message": q, "source": "apple"]) }
            } else if matches.count == 1, let s = matches.first {
                prompt =
                    s.name + "\n"
                    + s.actions.map { (home.data.device($0.entity_id)?.name ?? "未知设备") + " · " + $0.summary }
                    .joined(separator: "\n")
                execute = { try await home.run(s) }
            } else {
                let cmd = try home.data.parse(q)
                prompt = (home.data.device(cmd.entity_id)?.name ?? "") + " · " + cmd.summary
                execute = { try await home.send(cmd) }
            }
            home.messages.append("我 · " + q)
            confirm = true
        } catch { home.tell(error.localizedDescription) }
    }
}

struct ActivityPage: View {
    @EnvironmentObject var home: Home
    @Environment(\.colorScheme) var scheme
    var body: some View {
        if home.data.events.isEmpty { Text("还没有操作记录。执行场景或控制设备后，记录会显示在这里。").foregroundStyle(.secondary) }
        LazyVStack(spacing: 10) {
            ForEach(Array(home.data.events.enumerated()), id: \.offset) { _, e in
                HStack {
                    Image(systemName: e.ok ? "checkmark.circle.fill" : "exclamationmark.circle.fill")
                        .foregroundStyle(e.ok ? Color.jade : .orange)
                    VStack(alignment: .leading, spacing: 5) {
                        Text(e.message)
                        Text(e.date).font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer()
                }.padding(15).panel(scheme == .dark)
            }
        }
    }
}

struct SettingsPage: View {
    @EnvironmentObject var home: Home
    @Environment(\.colorScheme) var scheme
    @Binding var appearance: Int
    @Binding var importing: Bool
    @State private var reset = false
    var body: some View {
        group("家庭中枢", "network") {
            Text(home.hub?.address ?? "体验家庭 · 数据保存在这台设备上").foregroundStyle(.secondary)
            HStack {
                Button(home.hub == nil ? "连接中枢" : "更换中枢") { home.sheet = .pair }
                if home.hub != nil {
                    Button("断开连接") { home.disconnect() }
                } else {
                    Button("重置体验家庭", role: .destructive) { reset = true }
                        .confirmationDialog("清除体验家庭的操作记录和本地修改？", isPresented: $reset, titleVisibility: .visible) {
                            Button("重置", role: .destructive) { home.disconnect(reset: true) }
                        }
                }
            }.disabled(home.busy)
            if home.ready, let missing = home.data.missing, !missing.isEmpty {
                Text("未找到设备 · " + missing.joined(separator: "、")).foregroundStyle(.orange)
            }
        }
        group("户型与扫描", "viewfinder") {
            Text((home.plan.sample ? "示例户型" : "我的户型") + "  ·  " + home.plan.summary).foregroundStyle(.secondary)
            HStack {
                #if os(iOS)
                    Button("扫描我的家") { home.sheet = .scan }
                    Button("导入 JSON") { importing = true }
                #else
                    Button("导入 ZIP 或 scan.json") { importing = true }
                #endif
                if !home.plan.sample { Button("恢复示例") { home.useExample() } }
            }
            Text("户型仅保存在本机，按房间名称筛选设备。家具和尺寸仅供参考。").font(.caption).foregroundStyle(.secondary)
        }
        group("外观", "moon") {
            Picker("明暗", selection: $appearance) {
                Text("跟随系统").tag(0)
                Text("浅色").tag(1)
                Text("深色").tag(2)
            }.pickerStyle(.segmented).labelsHidden().frame(maxWidth: 380)
        }
        if home.hub != nil && home.ready {
            group("电脑与音箱", "hifispeaker") {
                Button("发现设备") { home.task { try await home.discover() } }.disabled(home.busy)
                ForEach(Array(home.devicesFound.enumerated()), id: \.offset) { _, device in
                    ExternalControl(device: device).disabled(home.busy || !home.writable)
                }
            }
        }
        Text("AllLink  v" + (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""))
            .font(.footnote).foregroundStyle(.secondary)
    }
    func group<Content: View>(_ title: String, _ icon: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 13) {
            Label(title, systemImage: icon).font(.headline)
            content()
        }.frame(maxWidth: .infinity, alignment: .leading).padding(20).panel(scheme == .dark)
    }
}

struct ExternalControl: View {
    @EnvironmentObject var home: Home
    let device: [String: Any]
    @State private var confirm = false
    @State private var operation = ""
    @State private var minutes = 30
    @State private var level = 35.0
    @State private var announcement = ""
    let actions = [
        "lock_screen": "锁屏", "mute": "静音", "unmute": "取消静音", "shutdown_timer": "定时关机", "cancel_shutdown": "取消关机",
    ]
    var body: some View {
        let name = device["name"] as? String ?? device["device_id"] as? String ?? ""
        VStack(alignment: .leading, spacing: 10) {
            Divider()
            Text(name).bold()
            if let id = device["device_id"] as? String {
                Stepper("关机倒计时 \(minutes) 分钟", value: $minutes, in: 1...1440)
                Menu("电脑操作") {
                    ForEach(actions.keys.sorted(), id: \.self) { key in
                        Button(actions[key]!) {
                            operation = key
                            confirm = true
                        }
                    }
                }.fixedSize().alert("确认操作 \(name)", isPresented: $confirm) {
                    Button("取消", role: .cancel) {}
                    Button("执行") {
                        var body: [String: Any] = ["target_device": id, "action": operation]
                        if operation == "shutdown_timer" { body["minutes"] = minutes }
                        home.task { try await home.external("computers/command", body) }
                    }
                } message: {
                    Text((actions[operation] ?? "") + (operation == "shutdown_timer" ? " · \(minutes) 分钟" : ""))
                }
            } else if !name.isEmpty {
                HStack {
                    Button("播放 / 暂停") { post("playback", "action", "toggle", name) }
                    Slider(value: $level, in: 0...100, step: 1)
                    Button("音量 \(Int(level))%") { post("volume", "level", level, name) }
                }
                HStack {
                    TextField("播报内容", text: $announcement).textFieldStyle(.roundedBorder)
                    Button("播报") { post("tts", "text", announcement, name) }.disabled(announcement.clean.isEmpty)
                }
            }
        }
    }
    func post(_ path: String, _ key: String, _ value: Any, _ name: String) {
        home.task { try await home.external("homepod/" + path, ["device_name": name, key: value]) }
    }
}
