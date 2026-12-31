import Metal
import RealityKit
import SwiftUI

#if os(macOS)
    typealias NativeColor = NSColor
    typealias RealityRepresentable = NSViewRepresentable
#else
    typealias NativeColor = UIColor
    typealias RealityRepresentable = UIViewRepresentable
#endif

private let floorTints = [0xEAC497, 0xA5CDBF, 0xAEC6D7, 0xD1B6CE]
private func planColor(_ hex: Int) -> NativeColor {
    NativeColor(
        red: CGFloat(hex >> 16) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255,
        alpha: 1)
}

struct Viewpoint {
    var heading: Float = -0.41
    var elevation: Float = 0.83
    var zoom: CGFloat = 1
    var pan: CGSize = .zero
    mutating func scale(_ change: CGFloat) { zoom = min(5, max(0.55, zoom * change)) }
    func transform(_ plan: Plan, _ size: CGSize) -> CGAffineTransform {
        let scale = min(size.width / CGFloat(plan.span.x), size.height / CGFloat(plan.span.y)) * 0.79 * zoom
        return CGAffineTransform(translationX: size.width / 2 + pan.width, y: size.height / 2 + pan.height)
            .scaledBy(x: scale, y: scale).translatedBy(x: -CGFloat(plan.center.x), y: -CGFloat(plan.center.y))
    }
}
extension SIMD2 where Scalar == Float {
    fileprivate var cg: CGPoint { CGPoint(x: CGFloat(x), y: CGFloat(y)) }
}

struct PlanCanvas: View {
    let pins: [Placement]
    let plan: Plan
    let pose: Viewpoint
    var body: some View {
        Canvas { context, size in
            let transform = pose.transform(plan, size)
            func line(_ e: Edge, _ color: Color, _ width: CGFloat) {
                var p = Path()
                p.move(to: e.a.cg.applying(transform))
                p.addLine(to: e.b.cg.applying(transform))
                context.stroke(p, with: .color(color), style: StrokeStyle(lineWidth: width, lineCap: .square))
            }
            for (index, room) in plan.rooms.enumerated() {
                var path = Path()
                path.addLines(room.points.map { $0.cg.applying(transform) })
                path.closeSubpath()
                context.fill(path, with: .color(Color(planColor(floorTints[index % floorTints.count]))))
                for item in room.objects {
                    let rect = CGRect(
                        x: -CGFloat(item.w) / 2, y: -CGFloat(item.d) / 2, width: CGFloat(item.w),
                        height: CGFloat(item.d))
                    let matrix = transform.translatedBy(x: CGFloat(item.x), y: CGFloat(item.z)).rotated(
                        by: -CGFloat(item.yaw))
                    let shape = Path(roundedRect: rect, cornerRadius: 0.06).applying(matrix)
                    context.fill(shape, with: .color(.white.opacity(0.62)))
                    context.stroke(shape, with: .color(.black.opacity(0.21)), lineWidth: 1)
                }
            }
            for room in plan.rooms {
                for e in room.wallSpans(plan.openings) {
                    line(e, Color(planColor(0x5E5147)), max(3, transform.a * 0.10))
                }
            }
            for o in plan.openings { line(o.edge, o.kind == "window" ? .cyan : .orange, 2) }
            for pin in pins {
                let p = pin.point.cg.applying(transform)
                let dot = Path(ellipseIn: CGRect(x: p.x - 5, y: p.y - 5, width: 10, height: 10))
                context.fill(dot, with: .color(.orange))
                context.stroke(dot, with: .color(.white), lineWidth: 1.5)
            }
            for room in plan.rooms {
                let center = room.center.cg.applying(transform)
                let label = Text(room.name).font(.system(size: 14, weight: .bold)).foregroundColor(
                    Color(planColor(0x263938)))
                context.draw(label, at: center)
            }
        }
    }
}

@MainActor final class FloorPicker: ObservableObject {
    weak var view: ARView?
    func pick(_ point: CGPoint, in plan: Plan) -> Area? {
        guard let hit = view?.unproject(point, ontoPlane: matrix_identity_float4x4) else { return nil }
        let world = Point(hit.x, hit.z) + plan.center
        return plan.rooms.first { $0.contains(world) }
    }
}

@MainActor struct ModelView: RealityRepresentable {
    let plan: Plan
    let pose: Viewpoint
    let size: CGSize
    let picker: FloorPicker
    let pins: [Placement]
    var previewSpan: Float?
    @MainActor final class Coordinator {
        let camera = PerspectiveCamera()
        func install(_ view: ARView, _ plan: Plan, _ pins: [Placement], preview: Bool) {
            view.environment.background = .color(planColor(0x203536))
            let anchor = AnchorEntity(world: .zero)
            camera.camera.fieldOfViewInDegrees = 43
            camera.camera.far = 1500
            anchor.addChild(camera)
            let sun = DirectionalLight()
            sun.light.intensity = 2000
            sun.look(at: .zero, from: [-3, 9, 5], relativeTo: nil)
            anchor.addChild(sun)
            let model = Entity()
            model.position = [-plan.center.x, 0, -plan.center.y]
            anchor.addChild(model)
            func box(
                _ center: Point, _ width: Float, _ depth: Float, _ bottom: Float, _ h: Float, _ yaw: Float,
                _ color: Int, _ radius: Float = 0.015
            ) {
                guard width > 0.001, depth > 0.001, h > 0.001 else { return }
                let r = min(radius, min(width, depth, h) * 0.45)
                let mesh = MeshResource.generateBox(size: [width, h, depth], cornerRadius: r)
                let m = SimpleMaterial(color: planColor(color), roughness: 0.95, isMetallic: false)
                let entity = ModelEntity(mesh: mesh, materials: [m])
                entity.position = [center.x, bottom + h / 2, center.y]
                entity.orientation = simd_quatf(angle: yaw, axis: [0, 1, 0])
                model.addChild(entity)
            }
            if preview {
                camera.camera.near = 0.001
                DeviceMeshes.install(pins, in: model)
                view.scene.addAnchor(anchor)
                return
            }
            let cuts = plan.openings
            for (i, room) in plan.rooms.enumerated() {
                var mesh = MeshDescriptor()
                mesh.positions = MeshBuffers.Positions(room.points.map { SIMD3<Float>($0.x, 0, $0.y) })
                mesh.normals = MeshBuffers.Normals(room.points.map { _ in SIMD3<Float>(0, 1, 0) })
                mesh.primitives = .triangles(room.triangles)
                if let resource = try? MeshResource.generate(from: [mesh]) {
                    let floor = SimpleMaterial(
                        color: planColor(floorTints[i % floorTints.count]), roughness: 1, isMetallic: false)
                    model.addChild(ModelEntity(mesh: resource, materials: [floor]))
                }
                for edge in room.wallSpans(cuts) {
                    box(edge.center, edge.length + 0.08, 0.13, -0.06, 0.96, edge.angle, 0xFFF5E7)
                    box(edge.center, edge.length + 0.08, 0.14, 0.9, 0.035, edge.angle, 0xFEF9EF)
                }
                for item in room.objects {
                    if item.kind == "television"
                        && pins.contains(where: { $0.model == "tv" && distance($0.point, item.point) < 0.4 })
                    {
                        continue
                    }
                    let p = item.point
                    let a = item.yaw
                    let w = item.w
                    let d = max(0.08, item.d)
                    let h = max(0.12, min(item.h, 1.25))
                    let side = Point(cos(a), -sin(a))
                    let back = Point(sin(a), cos(a))
                    switch item.kind {
                    case "sofa", "bed":
                        let bed = item.kind == "bed"
                        box(p, w, d, 0, 0.37, a, bed ? 0x96735B : 0xA47856, 0.07)
                        box(
                            p - back * (d * 0.42), w, d * 0.16, 0.33, 0.46, a, bed ? 0xBA916E : 0xECD5BB, 0.06
                        )
                        for sign: Float in [-1, 1] {
                            box(
                                p + side * (sign * w * 0.24), w * 0.47, d * 0.82, 0.36, 0.18, a,
                                bed ? 0xE6EFEA : 0xFFF0D7, 0.08)
                            box(
                                p + side * (sign * w * 0.23) - back * (d * 0.28), w * 0.37, d * 0.23, 0.55,
                                0.14, a,
                                0xFFFBF4, 0.06)
                        }
                        if bed {
                            box(p + back * (d * 0.2), w * 0.99, d * 0.52, 0.51, 0.09, a, 0x83B6AE, 0.04)
                        }
                    case "chair", "table":
                        let height: Float = item.kind == "chair" ? 0.42 : h
                        box(p, w, d, height - 0.08, 0.08, a, 0xBF8853)
                        for x: Float in [-0.39, 0.39] {
                            for y: Float in [-0.39, 0.39] {
                                box(
                                    p + side * (x * w) + back * (y * d), 0.055, 0.055, 0, height - 0.08, a,
                                    0x785339
                                )
                            }
                        }
                        if item.kind == "chair" {
                            box(p - back * d * 0.46, w, 0.08, height, 0.4, a, 0x825F47)
                        }
                    case "television", "tv": box(p, w, d, 0, h, a, 0x334344)
                    default: box(p, w, d, 0, h, a, 0xD3B99C, 0.025)
                    }
                }
            }
            for o in cuts {
                if o.kind == "window" {
                    box(o.point, o.w, 0.12, 0, 0.32, o.yaw, 0xF1E8D6)
                    box(o.point, o.w, 0.055, 0.32, 0.50, o.yaw, 0x84C5DF)
                    box(o.point, o.w, 0.08, 0.82, 0.035, o.yaw, 0xF5F8F3)
                } else {
                    box(o.point, o.w, 0.16, 0, 0.02, o.yaw, 0xBB7947)
                }
            }
            DeviceMeshes.install(pins, in: model)
            view.scene.addAnchor(anchor)
        }
    }
    func makeCoordinator() -> Coordinator { Coordinator() }
    func sync(_ c: Coordinator) {
        let aspect = max(0.1, Float(size.width / max(1, size.height)))
        let dir = SIMD3<Float>(
            sin(pose.heading) * cos(pose.elevation), sin(pose.elevation),
            cos(pose.heading) * cos(pose.elevation))
        let radius = previewSpan.map { $0 * 0.6 } ?? (length(plan.span) * 0.5)
        let dist = (radius * 2.77 / max(0.1, min(1, aspect))) / Float(pose.zoom)
        let target = SIMD3<Float>(0, previewSpan == nil ? 0.3 : 0, 0)
        c.camera.look(at: target, from: target + dir * dist, relativeTo: nil)
    }
    #if os(macOS)
        func makeNSView(context: Context) -> ARView {
            let v = ARView(frame: .zero)
            picker.view = v
            context.coordinator.install(v, plan, pins, preview: previewSpan != nil)
            return v
        }
        func updateNSView(_ view: ARView, context: Context) { sync(context.coordinator) }
    #else
        func makeUIView(context: Context) -> ARView {
            let v = ARView(frame: .zero, cameraMode: .nonAR, automaticallyConfigureSession: false)
            picker.view = v
            context.coordinator.install(v, plan, pins, preview: previewSpan != nil)
            return v
        }
        func updateUIView(_ view: ARView, context: Context) { sync(context.coordinator) }
    #endif
}

struct SpaceViewer: View {
    @EnvironmentObject var home: Home
    @StateObject private var picker = FloorPicker()
    @State private var pose = Viewpoint()
    @GestureState private var offset = CGSize.zero
    @GestureState private var scale: CGFloat = 1
    var threeD: Bool { home.mode == 2 && MTLCreateSystemDefaultDevice() != nil }
    func hitDevice(_ tap: CGPoint, _ plan: Plan, _ size: CGSize, _ pins: [Placement]) -> String? {
        var best: CGFloat = 16
        var id: String?
        for pin in pins {
            let point: CGPoint
            if threeD {
                let p = pin.point - plan.center
                let height = home.data.device(pin.id)?.product?.mm.last ?? 0
                guard let screen = picker.view?.project([p.x, pin.displayBase + Float(height / 2000), p.y])
                else { continue }
                point = screen
            } else {
                point = pin.point.cg.applying(current.transform(plan, size))
            }
            let delta = hypot(point.x - tap.x, point.y - tap.y)
            if delta < best {
                best = delta
                id = pin.id
            }
        }
        return id
    }
    func moved(_ size: CGSize) -> Viewpoint {
        var v = pose
        if threeD {
            v.heading -= Float(size.width) * 0.008
            v.elevation = min(1.51, max(0.18, v.elevation + Float(size.height) * 0.006))
        } else {
            v.pan.width += size.width
            v.pan.height += size.height
        }
        return v
    }
    var current: Viewpoint {
        var v = moved(offset)
        v.scale(scale)
        return v
    }
    var body: some View {
        let plan = home.plan.subset(home.focus)
        let pins = home.placements.filter { home.focus.isEmpty || home.focus == $0.room_id }
        GeometryReader { geo in
            ZStack {
                Color(planColor(0x203536))
                if threeD {
                    ModelView(plan: plan, pose: current, size: geo.size, picker: picker, pins: pins)
                        .allowsHitTesting(false)
                } else {
                    PlanCanvas(pins: pins, plan: plan, pose: current)
                }
                Color.clear.contentShape(Rectangle())
                    .gesture(
                        DragGesture().updating($offset) { g, value, _ in value = g.translation }
                            .onEnded { pose = moved($0.translation) }
                    )
                    .simultaneousGesture(
                        MagnificationGesture().updating($scale) { g, value, _ in value = g }.onEnded {
                            pose.scale($0)
                        }
                    )
                    .simultaneousGesture(
                        SpatialTapGesture().onEnded { event in
                            if let id = hitDevice(event.location, plan, geo.size, pins) {
                                home.sheet = .device(id)
                                return
                            }
                            if threeD {
                                if let room = picker.pick(event.location, in: plan) { home.selectRoom(room) }
                                return
                            }
                            let p = event.location.applying(current.transform(plan, geo.size).inverted())
                            if let room = plan.rooms.first(where: { $0.contains([Float(p.x), Float(p.y)]) }) {
                                home.selectRoom(room)
                            }
                        })
                VStack(alignment: .leading) {
                    Text(home.usingShared ? "共享户型" : home.plan.sample ? "示例户型" : "我的户型").font(.headline)
                    Text(plan.summary).font(.caption).opacity(0.8)
                    Spacer()
                    HStack {
                        Text(threeD ? "拖动旋转 · 双指缩放" : home.mode == 2 ? "当前设备使用平面图" : "拖动平移 · 点选房间").font(
                            .caption)
                        Spacer()
                        ForEach(["minus", "plus", "arrow.counterclockwise"], id: \.self) { icon in
                            Button {
                                if icon == "minus" {
                                    pose.scale(0.8)
                                } else if icon == "plus" {
                                    pose.scale(1.25)
                                } else {
                                    pose = Viewpoint()
                                }
                            } label: {
                                Image(systemName: icon).frame(width: 32, height: 32).background(
                                    .white.opacity(0.17), in: Circle())
                            }
                            .accessibilityLabel(icon == "minus" ? "缩小" : icon == "plus" ? "放大" : "复位")
                        }
                    }
                }.padding(16).foregroundStyle(.white).buttonStyle(.plain)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 23, style: .continuous))
    }
}

extension Home {
    func selectRoom(_ room: Area?) {
        focus = room?.id ?? ""
        filter = room?.name ?? ""
    }
}

// Decode only the built-in mesh library. Remote layouts may select a key, never a file or URL.
@MainActor private enum DeviceMeshes {
    static let library: [String: Data] = {
        guard let url = Bundle.main.url(forResource: "meshes", withExtension: "json"),
            let data = try? Data(contentsOf: url)
        else { return [:] }
        return (try? JSONDecoder().decode([String: Data].self, from: data)) ?? [:]
    }()
    static func install(_ pins: [Placement], in root: Entity) {
        typealias Vertex = SIMD3<Float>
        var groups = [Int: [Vertex]]()
        var total = 0
        for pin in pins {
            guard let data = library[pin.model], data.count % 24 == 0 else { continue }
            total += data.count
            if total > 1_800_000 { break }
            let rotation = simd_quatf(angle: pin.yaw, axis: [0, 1, 0])
            let center = Vertex(pin.x, pin.displayBase, pin.z)
            data.withUnsafeBytes { buffer in
                func short(_ n: Int) -> Int {
                    Int(Int16(littleEndian: buffer.loadUnaligned(fromByteOffset: n * 2, as: Int16.self)))
                }
                for i in stride(from: 0, to: data.count / 2, by: 12) {
                    let color = short(i + 9) << 16 | short(i + 10) << 8 | short(i + 11)
                    for j in stride(from: i, to: i + 9, by: 3) {
                        let p = Vertex(Float(short(j)), Float(short(j + 1)), Float(short(j + 2))) / 10000
                        groups[color, default: []].append(rotation.act(p) + center)
                    }
                }
            }
        }
        for (color, vertices) in groups {
            var mesh = MeshDescriptor()
            mesh.positions = MeshBuffers.Positions(vertices)
            mesh.primitives = .triangles((0..<vertices.count).map(UInt32.init))
            if let resource = try? MeshResource.generate(from: [mesh]) {
                let material = SimpleMaterial(color: planColor(color), roughness: 0.73, isMetallic: false)
                root.addChild(ModelEntity(mesh: resource, materials: [material]))
            }
        }
    }
}

struct ProductPreview: View {
    let product: Device.Product
    @StateObject private var picker = FloorPicker()
    @State private var pose = Viewpoint(heading: 0.5, elevation: 0.37)
    @GestureState private var drag = CGSize.zero

    private func moved(_ delta: CGSize) -> Viewpoint {
        var p = pose
        p.heading -= Float(delta.width) * 0.015
        p.elevation = min(1.5, max(-1.5, pose.elevation + Float(delta.height) * 0.012))
        return p
    }
    var body: some View {
        if MTLCreateSystemDefaultDevice() != nil, product.mm.count == 3 {
            let span = Float(sqrt(product.mm.reduce(0) { $0 + $1 * $1 }) / 1000)
            let center = Plan.example.center
            let pin = Placement(
                entity_id: "preview", model: product.key, room_id: "",
                x: center.x, z: center.y, base: -Float(product.mm[2] / 2000), yaw: 0)
            GeometryReader { geo in
                ModelView(
                    plan: .example, pose: moved(drag), size: geo.size, picker: picker, pins: [pin],
                    previewSpan: span
                )
                .allowsHitTesting(false)
                .overlay(
                    Color.clear.contentShape(Rectangle())
                        .gesture(
                            DragGesture().updating($drag) { value, state, _ in state = value.translation }
                                .onEnded { pose = moved($0.translation) }))
            }
            .frame(height: 180)
            .clipShape(RoundedRectangle(cornerRadius: 16))
            .accessibilityLabel("拖动旋转设备模型")
            .onAppear { if product.key == "cassette" { pose.elevation = -0.65 } }
        }
    }
}
