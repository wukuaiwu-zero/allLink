import Foundation
import simd

typealias Point = SIMD2<Float>
func wedge(_ a: Point, _ b: Point) -> Float { a.x * b.y - a.y * b.x }
struct Edge {
    let a, b: Point
    var length: Float { distance(a, b) }
    var center: Point { (a + b) / 2 }
    var angle: Float { atan2(a.y - b.y, b.x - a.x) }
}

struct Part: Codable {
    var id: String?
    var y: Float?
    let kind: String
    let x, z, w, d, h, yaw: Float
    var point: Point { [x, z] }
    var edge: Edge {
        let v = Point(cos(yaw), -sin(yaw)) * (w / 2)
        return Edge(a: point - v, b: point + v)
    }
    func valid() -> Bool {
        abs(x) < 10000 && abs(z) < 10000 && w > 0 && w < 500 && abs(d) < 500 && abs(h) < 500 && abs(yaw) < 1000
    }
}

struct Area: Codable, Identifiable {
    let id, name: String
    let points: [Point]
    let openings, objects: [Part]
    var edges: [Edge] { points.indices.map { Edge(a: points[$0], b: points[($0 + 1) % points.count]) } }
    var metres: Float { abs(edges.reduce(0) { $0 + wedge($1.a, $1.b) }) / 2 }
    var center: Point { points.reduce(Point.zero, +) / Float(points.count) }
    func contains(_ point: Point) -> Bool {
        edges.filter { e in
            (e.a.y > point.y) != (e.b.y > point.y)
                && point.x < e.a.x + (e.b.x - e.a.x) * (point.y - e.a.y) / (e.b.y - e.a.y)
        }.count % 2 == 1
    }

    // Clip ears of the measured contour, preserving recesses and concave rooms.
    var triangles: [UInt32] {
        var ring = Array(points.indices)
        if edges.reduce(Float.zero, { $0 + wedge($1.a, $1.b) }) < 0 { ring.reverse() }
        var result = [UInt32]()
        while ring.count >= 3 {
            var cut = false
            for (i, b) in ring.enumerated() {
                let a = ring[(i + ring.count - 1) % ring.count]
                let c = ring[(i + 1) % ring.count]
                let p = points[a]
                let q = points[b]
                let r = points[c]
                let turn = wedge(q - p, r - p)
                if abs(turn) < 0.000001 {
                    ring.remove(at: i)
                    cut = true
                    break
                }
                if turn < 0 { continue }
                if ring.contains(where: { k in
                    let u = points[k]
                    return k != a && k != b && k != c && wedge(q - p, u - p) >= 0 && wedge(r - q, u - q) >= 0
                        && wedge(p - r, u - r) >= 0
                }) {
                    continue
                }
                result += [UInt32(a), UInt32(c), UInt32(b)]
                ring.remove(at: i)
                cut = true
                break
            }
            if !cut { return [] }
        }
        return result
    }
    func wallSpans(_ cuts: [Part]) -> [Edge] {
        edges.flatMap { edge -> [Edge] in
            let length = edge.length
            guard length > 0.001 else { return [] }
            let unit = (edge.b - edge.a) / length
            var gaps = [(Float, Float)]()
            for cut in cuts {
                let opening = cut.edge
                if abs(wedge(unit, cut.point - edge.a)) > 0.12
                    || abs(wedge(unit, opening.b - opening.a)) > 0.08 * cut.w
                {
                    continue
                }
                let a = dot(unit, opening.a - edge.a)
                let b = dot(unit, opening.b - edge.a)
                let lo = max(min(a, b), 0)
                let hi = min(max(a, b), length)
                if hi > lo { gaps.append((lo, hi)) }
            }
            var last: Float = 0
            var result = [Edge]()
            for (lo, hi) in gaps.sorted(by: { $0.0 < $1.0 }) + [(length, length)] {
                if lo - last > 0.005 { result.append(Edge(a: edge.a + unit * last, b: edge.a + unit * lo)) }
                last = max(last, hi)
            }
            return result
        }
    }
}

struct Plan: Codable {
    let rooms: [Area]
    var sample: Bool = false
    var source: Scan?
    var center: Point { (minimum + maximum) / 2 }
    var minimum: Point { rooms.flatMap(\.points).reduce(Point(repeating: .greatestFiniteMagnitude), simd_min) }
    var maximum: Point { rooms.flatMap(\.points).reduce(Point(repeating: -.greatestFiniteMagnitude), simd_max) }
    var span: Point { maximum - minimum }
    var openings: [Part] { rooms.flatMap(\.openings) }
    var summary: String { "\(rooms.count) 间  ·  约 \(Double(rooms.reduce(Float.zero){$0 + $1.metres}).label) m²" }
    func subset(_ id: String) -> Self {
        guard let room = rooms.first(where: { $0.id == id }) else { return self }
        return Plan(rooms: [room], sample: sample)
    }

    struct Scan: Codable {
        let id: String?
        let format, unit: String
        let version: Int
        let rooms: [Room]
        struct Room: Codable {
            let id, name: String
            let walls, openings, objects: [Part]
            let floors: [[[Float]]]
        }
    }
    private static let invalid = HomeError("无法读取户型，请选择有效的 AllLinkScan v1 扫描文件")
    private static let limit = 8 * 1024 * 1024

    static func load(_ url: URL) throws -> Self {
        let bytes: Data
        #if os(macOS)
            if url.pathExtension.lowercased() == "zip" {
                // Stream only the manifest. Never extract, follow paths or load reference photos.
                let process = Process()
                let pipe = Pipe()
                process.executableURL = URL(fileURLWithPath: "/usr/bin/unzip")
                process.arguments = ["-p", url.path, "scan.json", "*/scan.json"]
                process.standardOutput = pipe
                process.standardError = FileHandle.nullDevice
                try process.run()
                let read = pipe.fileHandleForReading
                defer {
                    try? read.close()
                    if process.isRunning { process.terminate() }
                }
                bytes = try read.read(upToCount: limit + 1) ?? Data()
                guard bytes.count <= limit else { throw invalid }
                process.waitUntilExit()
                guard [0, 1, 11].contains(process.terminationStatus) else { throw invalid }
            } else {
                bytes = try readJSON(url)
            }
        #else
            bytes = try readJSON(url)
        #endif
        guard let scan = try? JSONDecoder().decode(Scan.self, from: bytes),
            scan.format == "AllLinkScan", scan.version == 1, scan.unit == "m"
        else { throw invalid }
        return try from(scan)
    }
    static func from(_ scan: Scan) throws -> Self {
        let rooms = try scan.rooms.map { room -> Area in
            let corners = room.floors.max(by: { $0.count < $1.count }) ?? []
            var points = try corners.map { pair -> Point in
                guard pair.count == 2 else { throw invalid }
                return Point(pair[0], pair[1])
            }
            if points.isEmpty {
                // Older RoomPlan exports have only unordered wall endpoints.
                let ends = room.walls.flatMap { [$0.edge.a, $0.edge.b] }
                guard ends.count >= 6 && ends.count <= 512 else { throw invalid }
                var unique = [Point]()
                for p in ends where !unique.contains(where: { distance(p, $0) < 0.12 }) { unique.append(p) }
                let c = unique.reduce(Point.zero, +) / Float(unique.count)
                points = unique.sorted { atan2($0.y - c.y, $0.x - c.x) < atan2($1.y - c.y, $1.x - c.x) }
            }
            if let first = points.first, let last = points.last, distance(first, last) < 0.001 {
                points.removeLast()
            }
            return Area(
                id: room.id, name: room.name, points: points, openings: room.openings, objects: room.objects)
        }
        return try Plan(rooms: rooms, source: scan).checked()
    }
    private static func readJSON(_ url: URL) throws -> Data {
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        guard let data = try handle.read(upToCount: limit + 1), data.count <= limit else { throw invalid }
        return data
    }
    static func decode(_ bytes: Data) throws -> Self {
        try JSONDecoder().decode(Self.self, from: bytes).checked()
    }
    func checked() throws -> Self {
        guard (1...64).contains(rooms.count), Set(rooms.map(\.id)).count == rooms.count,
            rooms.reduce(0, { $0 + $1.objects.count + $1.openings.count + $1.points.count }) <= 3000
        else { throw Self.invalid }
        for room in rooms {
            guard !room.id.isEmpty, !room.name.isEmpty, (3...256).contains(room.points.count),
                room.points.allSatisfy({ abs($0.x) < 10000 && abs($0.y) < 10000 }),
                (room.openings + room.objects).allSatisfy({ $0.valid() }), room.metres > 0.1,
                !room.triangles.isEmpty
            else { throw Self.invalid }
        }
        return self
    }
    static let example: Plan = {
        func part(
            _ kind: String, _ x: Float, _ z: Float, _ w: Float, _ d: Float = 0, _ h: Float = 0.7, _ yaw: Float = 0
        ) -> Part {
            Part(kind: kind, x: x, z: z, w: w, d: d, h: h, yaw: yaw)
        }
        func room(_ name: String, _ x: Float, _ z: Float, _ w: Float, _ d: Float, _ gaps: [Part], _ objects: [Part])
            -> Area
        {
            Area(
                id: name, name: name, points: [[x, z], [x + w, z], [x + w, z + d], [x, z + d]], openings: gaps,
                objects: objects)
        }
        let door = part("door", 4.5, 2.55, 0.94, 0, 2, .pi / 2)
        let door2 = part("door", 4.5, 4.45, 0.94, 0, 2, .pi / 2)
        return Plan(
            rooms: [
                room(
                    "客厅", 0, 0, 4.5, 6, [door, door2, part("window", 2.3, 0, 2.8), part("door", 1, 6, 1)],
                    [
                        part("sofa", 1, 2.8, 2.8, 1, 0.85, .pi / 2),
                        part("table", 2.2, 2.8, 1.2, 0.64, 0.42, .pi / 2),
                        part("television", 4.1, 1, 1.5, 0.36, 0.75, -.pi / 2), part("table", 2.9, 5, 1.45, 0.8),
                        part("chair", 2.9, 4.3, 0.5, 0.48), part("chair", 2.9, 5.7, 0.5, 0.48),
                    ]),
                room(
                    "卧室", 4.5, 0, 3.65, 3.4, [door, part("window", 6.4, 0, 2.3)],
                    [part("bed", 6.8, 1.44, 1.8, 2.16, 0.6, .pi / 2), part("storage", 6.8, 3.05, 2.3, 0.5, 1.8)]),
                room(
                    "书房", 4.5, 3.4, 3.65, 2.6, [door2, part("window", 8.15, 4.6, 1.4, 0, 1, .pi / 2)],
                    [
                        part("table", 7.55, 4.75, 1.9, 0.68, 0.74, .pi / 2), part("chair", 6.8, 4.6, 0.58, 0.58),
                        part("storage", 5.9, 5.68, 2.2, 0.42, 1.8),
                    ]),
            ], sample: true)
    }()
}
