import SwiftUI
import UniformTypeIdentifiers

extension Color {
    static let amber = Color(red: 0.80, green: 0.44, blue: 0.13)
    static let jade = Color(red: 0.12, green: 0.55, blue: 0.48)
}
extension View {
    func panel(_ dark: Bool, _ radius: CGFloat = 18) -> some View {
        self.background(
            dark ? Color.white.opacity(0.075) : .white,
            in: RoundedRectangle(cornerRadius: radius, style: .continuous))
    }
}
extension Routine {
    var color: Color { ["home": .amber, "movie": .jade, "night": .indigo, "away": .orange][id] ?? .teal }
}

struct Dashboard: View {
    @EnvironmentObject var home: Home
    @Environment(\.colorScheme) var scheme
    @Environment(\.scenePhase) var phase
    @AppStorage("appearance") var appearance = 0
    @State private var importing = false
    private var dark: Bool { scheme == .dark }
    private var background: Color { dark ? Color(white: 0.092) : Color(red: 0.968, green: 0.963, blue: 0.949) }
    var body: some View {
        #if os(macOS)
            HStack(spacing: 0) {
                sidebar.frame(width: 208)
                Divider()
                page(home.page)
            }
            .background(.ultraThinMaterial)
            .frame(minWidth: 930, minHeight: 670)
            .modifier(AppEvents(appearance: appearance, importing: $importing))
        #else
            TabView(selection: $home.page) {
                ForEach(SectionID.allCases) { item in
                    page(item).tabItem { Label(item.rawValue, systemImage: item.icon) }.tag(item)
                }
            }.modifier(AppEvents(appearance: appearance, importing: $importing))
        #endif
    }
    #if os(macOS)
        var sidebar: some View {
            VStack(alignment: .leading, spacing: 7) {
                HStack(spacing: 10) {
                    Image(nsImage: NSApplication.shared.applicationIconImage).resizable().frame(
                        width: 42, height: 42)
                    Text("AllLink").font(.system(size: 22, weight: .bold, design: .rounded))
                }.padding(.top, 18).padding(.bottom, 24)
                ForEach(SectionID.allCases) { item in
                    let selected = home.page == item
                    Button {
                        home.page = item
                        if item == .home { home.selectRoom(nil) }
                    } label: {
                        HStack(spacing: 13) {
                            Image(systemName: item.icon).frame(width: 20)
                            Text(item.rawValue).fontWeight(selected ? .semibold : .regular)
                            Spacer()
                        }.font(.system(size: 15)).padding(.horizontal, 14).frame(height: 42)
                            .background(
                                selected ? Color.amber.opacity(0.14) : .clear,
                                in: RoundedRectangle(cornerRadius: 12)
                            )
                            .foregroundStyle(selected ? Color.amber : Color.primary)
                            .contentShape(Rectangle())
                    }.buttonStyle(.plain)
                }
                Divider().padding(.vertical, 11)
                HStack {
                    Text("房间").font(.subheadline.weight(.medium)).foregroundStyle(.secondary)
                    Spacer()
                    Button {
                        importing = true
                    } label: {
                        Image(systemName: "square.and.arrow.down")
                    }
                    .help("导入手机扫描的 ZIP 或 JSON").buttonStyle(.plain)
                }.padding(.horizontal, 13)
                ScrollView {
                    VStack(spacing: 2) {
                        if home.ready {
                            ForEach(home.data.rooms, id: \.self) { room in
                                Button {
                                    home.page = .home
                                    home.focus = ""
                                    home.filter = room
                                } label: {
                                    HStack {
                                        Image(
                                            systemName: room == "客厅"
                                                ? "sofa" : room == "卧室" ? "bed.double" : "square.grid.2x2"
                                        )
                                        .frame(width: 22)
                                        Text(room).lineLimit(1)
                                        Spacer()
                                        Text("\(home.data.devices.filter{$0.room == room}.count)").foregroundStyle(
                                            .secondary)
                                    }.font(.system(size: 14)).padding(.horizontal, 12).frame(height: 36)
                                        .contentShape(Rectangle())
                                        .foregroundStyle(
                                            home.filter == room && home.page == .home ? Color.amber : Color.primary)
                                }.buttonStyle(.plain)
                            }
                        }
                    }
                }
                Spacer(minLength: 8)
                Button {
                    home.sheet = .pair
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "house.and.flag.fill").font(.title3).foregroundStyle(.white)
                            .frame(width: 36, height: 36).background(.teal.gradient, in: Circle())
                        VStack(alignment: .leading, spacing: 4) {
                            Text(home.status).fontWeight(.semibold)
                            Text(home.hub == nil ? "连接家庭中枢" : "切换中枢").font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Image(systemName: "chevron.right").foregroundStyle(.secondary)
                    }.padding(10).panel(dark, 15)
                }.buttonStyle(.plain).disabled(home.busy)
            }.padding(16)
        }
    #endif
    func page(_ item: SectionID) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                HStack {
                    #if os(macOS)
                        Text(item.rawValue).font(.system(size: 25, weight: .bold))
                        if item == .home {
                            Circle().fill(home.ready ? Color.jade : .orange).frame(width: 7, height: 7).padding(
                                .leading, 8)
                            Text(home.status).font(.subheadline).foregroundStyle(.secondary)
                        }
                    #else
                        if item == .home {
                            Button {
                                home.sheet = .pair
                            } label: {
                                Label(home.status, systemImage: "house.fill").font(.headline)
                                Image(systemName: "chevron.down").font(.caption)
                            }.disabled(home.busy)
                        } else {
                            Text(item.rawValue).font(.title.bold())
                        }
                    #endif
                    Spacer()
                    if home.busy { ProgressView().controlSize(.small) }
                    Button {
                        home.task { await home.refresh() }
                    } label: {
                        Image(systemName: "arrow.clockwise").frame(width: 34, height: 34).panel(dark, 17)
                    }.accessibilityLabel("刷新").disabled(home.busy)
                    Button {
                        appearance = dark ? 1 : 2
                    } label: {
                        Image(systemName: dark ? "sun.max" : "moon").frame(width: 34, height: 34).panel(dark, 17)
                    }.accessibilityLabel("切换明暗")
                }.buttonStyle(.plain)
                if !home.ready {
                    VStack(alignment: .leading, spacing: 12) {
                        Label(home.error, systemImage: "wifi.exclamationmark").foregroundStyle(.orange)
                        HStack {
                            Button("重新连接") { home.task { await home.refresh() } }
                            Button("更换中枢") { home.sheet = .pair }
                            Button("断开连接") { home.disconnect() }
                        }.disabled(home.busy)
                    }.padding(20).frame(maxWidth: .infinity, alignment: .leading).panel(dark)
                }
                if home.ready || item == .settings {
                    switch item {
                    case .home: HomePage(importing: $importing)
                    case .scenes: ScenesPage()
                    case .assistant: AssistantPage()
                    case .events: ActivityPage()
                    case .settings: SettingsPage(appearance: $appearance, importing: $importing)
                    }
                }
            }.padding(.horizontal, sidePadding).padding(.vertical, 20).frame(maxWidth: 1340)
                .frame(maxWidth: .infinity)
        }.background(background.ignoresSafeArea()).id(item)
    }
    private var sidePadding: CGFloat {
        #if os(macOS)
            28
        #else
            17
        #endif
    }
}

struct Notice: View {
    @EnvironmentObject var home: Home
    var body: some View {
        if !home.note.isEmpty {
            Text(home.note).font(.callout.weight(.medium)).multilineTextAlignment(.center)
                .padding(.horizontal, 17).padding(.vertical, 11).background(
                    .regularMaterial, in: RoundedRectangle(cornerRadius: 16)
                )
                .shadow(color: .black.opacity(0.12), radius: 10, y: 5).padding().allowsHitTesting(false)
        }
    }
}

struct AppEvents: ViewModifier {
    @EnvironmentObject var home: Home
    @Environment(\.scenePhase) var phase
    let appearance: Int
    @Binding var importing: Bool
    func body(content: Content) -> some View {
        content.tint(.amber).preferredColorScheme(appearance == 0 ? nil : appearance == 2 ? .dark : .light)
            .overlay(alignment: .top) { Notice() }
            .sheet(item: $home.sheet) { sheet in
                Modal(sheet: sheet).environmentObject(home).tint(.amber)
            }
            .fileImporter(isPresented: $importing, allowedContentTypes: formats) { result in
                switch result {
                case .success(let url): home.importPlan(url)
                case .failure(let error): home.tell(error.localizedDescription)
                }
            }
            .task(id: home.connectionID.uuidString + (phase == .active ? "active" : "paused")) {
                guard phase == .active, let hub = home.hub else { return }
                await hub.listen {
                    if !Task.isCancelled && !home.busy && home.sheet == nil {
                        home.task { await home.refresh() }
                    }
                }
            }
            .task(id: phase) {
                guard phase == .active else { return }
                while !Task.isCancelled {
                    if home.hub != nil && !home.busy && home.sheet == nil {
                        home.task { await home.refresh() }
                    }
                    try? await Task.sleep(nanoseconds: 15_000_000_000)
                }
            }
    }
    var formats: [UTType] {
        #if os(macOS)
            [.zip, .json]
        #else
            [.json]
        #endif
    }
}

struct HomePage: View {
    @EnvironmentObject var home: Home
    @Environment(\.colorScheme) var scheme
    @Binding var importing: Bool
    var dark: Bool { scheme == .dark }
    var filtered: [Device] { home.data.devices.filter { home.filter.isEmpty || $0.room == home.filter } }
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if home.mode == 0 {
                Hero().frame(height: 224)
            } else {
                SpaceViewer().frame(height: spaceHeight).id(
                    home.focus + "\(home.mode)" + home.planRevision.uuidString)
            }
            HStack {
                Picker(
                    "视图",
                    selection: Binding(
                        get: { home.mode },
                        set: {
                            home.mode = $0
                            home.selectRoom(nil)
                        })
                ) {
                    Text("实景").tag(0)
                    Text("2D 平面").tag(1)
                    Text("3D 户型").tag(2)
                }.labelsHidden().pickerStyle(.segmented).frame(maxWidth: 360)
                Spacer()
                #if os(macOS)
                    Button {
                        importing = true
                    } label: {
                        Label("导入扫描包", systemImage: "square.and.arrow.down")
                    }.buttonStyle(.bordered)
                #else
                    Button {
                        home.sheet = .scan
                    } label: {
                        Label("扫描", systemImage: "viewfinder")
                    }.buttonStyle(.bordered)
                #endif
            }
            if home.mode != 0 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack {
                        chip("全屋", home.focus.isEmpty) { home.selectRoom(nil) }
                        ForEach(home.plan.rooms) { r in chip(r.name, home.focus == r.id) { home.selectRoom(r) } }
                    }
                }
            }
        }
        if !home.data.scenes.isEmpty {
            VStack(spacing: 12) {
                HStack {
                    Text("快捷场景").font(.title3.bold())
                    Spacer()
                    Button("管理场景  ›") { home.page = .scenes }.buttonStyle(.plain).foregroundStyle(Color.amber)
                }
                HStack(spacing: 10) {
                    ForEach(Array(home.data.scenes.prefix(4))) { scene in
                        let selected = home.active == scene.id
                        Button {
                            home.task { try await home.run(scene) }
                        } label: {
                            ViewThatFits(in: .horizontal) {
                                HStack(spacing: 12) {
                                    Image(systemName: scene.symbol).font(.title3)
                                    Text(scene.name).font(.headline)
                                }.fixedSize()
                                VStack(spacing: 6) {
                                    Image(systemName: scene.symbol).font(.title3)
                                    Text(scene.name).font(.subheadline).lineLimit(1)
                                }
                            }.frame(maxWidth: .infinity, minHeight: 72)
                                .foregroundStyle(selected ? .white : scene.color)
                                .background(selected ? scene.color : .clear, in: RoundedRectangle(cornerRadius: 16))
                                .panel(dark, 16).contentShape(Rectangle())
                        }.buttonStyle(.plain).disabled(!home.writable || home.busy)
                    }
                }
            }
        }
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("我的设备").font(.title3.bold())
                Text("\(filtered.count)").foregroundStyle(.secondary)
                Spacer()
                if home.data.read_only == true { Label("只读", systemImage: "lock").foregroundStyle(.secondary) }
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    chip("全部", home.filter.isEmpty) { home.selectRoom(nil) }
                    ForEach(home.data.rooms, id: \.self) { room in
                        chip(room, home.filter == room) {
                            home.focus = ""
                            home.filter = room
                        }
                    }
                }
            }
            if filtered.isEmpty {
                Text("还没有分到这个房间的设备。点击设备名称可以更改所属房间。").foregroundStyle(.secondary)
            }
            LazyVGrid(columns: columns, spacing: 13) {
                ForEach(filtered) { d in DeviceTile(device: d) }
            }
        }
    }
    var spaceHeight: CGFloat {
        #if os(macOS)
            410
        #else
            315
        #endif
    }
    var columns: [GridItem] {
        #if os(macOS)
            [GridItem(.adaptive(minimum: 192), spacing: 13)]
        #else
            [GridItem(.adaptive(minimum: 134), spacing: 12)]
        #endif
    }
    func chip(_ name: String, _ selected: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(name).font(.callout.weight(.medium)).padding(.vertical, 7).padding(.horizontal, 15)
                .foregroundStyle(selected ? Color.white : Color.primary)
                .background(selected ? Color(white: 0.18) : dark ? .white.opacity(0.08) : .white, in: Capsule())
        }.buttonStyle(.plain)
    }
}

struct Hero: View {
    @EnvironmentObject var home: Home
    private var living: [Device] { home.data.devices.filter { $0.room == "客厅" && $0.online } }
    private var light: Double {
        guard let lamp = living.first(where: { $0.domain == "light" }) else { return 0.84 }
        return lamp.on ? (lamp.attributes.brightness ?? 90) / 100 : 0
    }
    private var closed: Bool { living.first(where: { $0.domain == "cover" })?.on == false }
    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .bottomLeading) {
                photo.resizable().scaledToFill().frame(width: geo.size.width, height: geo.size.height).clipped()
                    .brightness((light - 1) * 0.26 - (closed ? 0.15 : 0))
                LinearGradient(
                    colors: [.black.opacity(0.62), .black.opacity(0.05)], startPoint: .leading, endPoint: .trailing)
                LinearGradient(colors: [.clear, .black.opacity(0.4)], startPoint: .center, endPoint: .bottom)
                if living.contains(where: { $0.state == "cool" }) { Color.blue.opacity(0.13) }
                VStack(alignment: .leading, spacing: 6) {
                    Text(
                        Date.now.formatted(
                            .dateTime.month().day().weekday(.wide).locale(Locale(identifier: "zh_CN")))
                    )
                    .font(.subheadline.weight(.medium)).opacity(0.88)
                    Text(greeting).font(.system(size: 34, weight: .semibold))
                    Spacer()
                    HStack(spacing: 26) {
                        if let value = living.first(where: { $0.attributes.device_class == "temperature" })?.state
                            ?? living.compactMap({ $0.attributes.current_temperature?.label }).first
                        {
                            metric(value + "°C", "客厅温度", "thermometer.medium")
                        }
                        if let humidity = living.first(where: { $0.attributes.device_class == "humidity" }) {
                            metric(humidity.state + "%", "相对湿度", "humidity")
                        }
                        metric(
                            "\(home.data.devices.filter{$0.online && $0.domain != "scene"}.count) 台", "在线设备", "wifi"
                        )
                    }
                }.padding(23).foregroundStyle(.white).shadow(color: .black.opacity(0.2), radius: 4)
            }
        }.clipShape(RoundedRectangle(cornerRadius: 23, style: .continuous))
    }
    func metric(_ text: String, _ name: String, _ symbol: String) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(text).font(.system(size: 24, weight: .semibold, design: .rounded))
            Label(name, systemImage: symbol).font(.caption).opacity(0.9)
        }.lineLimit(1).minimumScaleFactor(0.72)
    }
    private var greeting: String {
        switch Calendar.current.component(.hour, from: Date()) {
        case 5..<12: return "早上好"
        case 12..<18: return "下午好"
        default: return "晚上好"
        }
    }
    private var photo: Image {
        let file = Bundle.main.url(forResource: "home", withExtension: "webp")!
        #if os(macOS)
            return Image(nsImage: NSImage(contentsOf: file) ?? NSImage())
        #else
            return Image(uiImage: UIImage(contentsOfFile: file.path) ?? UIImage())
        #endif
    }
}

struct DeviceTile: View {
    @EnvironmentObject var home: Home
    @Environment(\.colorScheme) var scheme
    let device: Device
    var body: some View {
        VStack(alignment: .leading, spacing: 11) {
            HStack {
                Image(systemName: device.symbol).font(.system(size: 19)).foregroundStyle(color)
                    .frame(width: 37, height: 37).background(color.opacity(0.12), in: Circle())
                Spacer()
                if let op = device.toggle {
                    if device.domain == "scene" {
                        Button("执行") { home.task { try await home.send(op) } }.disabled(!home.writable || home.busy)
                    } else {
                        Toggle(
                            device.name,
                            isOn: Binding(get: { device.on }, set: { _ in home.task { try await home.send(op) } })
                        )
                        .labelsHidden().toggleStyle(.switch).tint(.jade).disabled(
                            !home.writable || home.busy || !device.online)
                    }
                }
            }
            Button {
                home.sheet = .device(device.id)
            } label: {
                VStack(alignment: .leading, spacing: 5) {
                    Text(device.name).font(.headline).lineLimit(1)
                    Text(device.room + " · " + device.detail).font(.caption).foregroundStyle(.secondary).lineLimit(
                        1)
                }.frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
            }.buttonStyle(.plain).disabled(home.busy)
        }.padding(16).panel(scheme == .dark)
    }
    var color: Color {
        if !device.on { return .secondary }
        switch device.domain {
        case "light": return .amber
        case "cover": return .indigo
        case "climate", "sensor": return .blue
        default: return .jade
        }
    }
}
