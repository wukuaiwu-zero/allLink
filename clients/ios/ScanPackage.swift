import Foundation

// Metres, right-handed ARKit world frame, +Y up. yaw rotates the local
// width axis towards -Z. Preserve world coordinates across all rooms.
struct ScanElement: Codable {
    var id: String
    var kind: String
    var x, y, z, w, h, d, yaw: Float
    var confidence: String
    var parent: String?
}

struct ScanPhoto: Codable {
    var path: String
    var transform: [Float]       // Column-major camera-to-world, before JPEG rotation
    var intrinsics: [Float]
    var width, height: Int       // Original sensor pixels
    var orientation: UInt32      // EXIF transformation applied to JPEG
    var timestamp: TimeInterval
}

struct ScanRoom: Codable {
    var id, name: String
    var walls, openings, objects: [ScanElement]
    var floors: [[[Float]]]      // One closed footprint per floor, XZ pairs
    var photos: [ScanPhoto]
}

struct ScanPackage: Codable {
    var format = "AllLinkScan"
    var version = 1
    var unit = "m"
    var id = UUID().uuidString
    var created = ISO8601DateFormatter().string(from: Date())
    var rooms = [ScanRoom]()

    var photoCount: Int { rooms.reduce(0) { $0 + $1.photos.count } }

    static func read(_ directory: URL) throws -> Self {
        try JSONDecoder().decode(Self.self, from: Data(contentsOf: directory.appendingPathComponent("scan.json")))
    }

    // Keep metadata as the commit point. Only completed rooms are exportable.
    mutating func append(_ room: ScanRoom, staging: URL, to directory: URL) throws {
        guard !room.walls.isEmpty, !rooms.contains(where: { $0.id == room.id }),
              UUID(uuidString: room.id) != nil else { throw CocoaError(.fileWriteInvalidFileName) }
        var updated = self
        updated.rooms.append(room)
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        let json = try encoder.encode(updated)
        let files = FileManager.default
        try files.createDirectory(at: directory, withIntermediateDirectories: true)
        let dest = directory.appendingPathComponent(room.id)
        try files.moveItem(at: staging, to: dest)
        do {
            try updated.floorplan().write(to: directory.appendingPathComponent("floorplan.svg"),
                                          atomically: true, encoding: .utf8)
            try json.write(to: directory.appendingPathComponent("scan.json"), options: .atomic)
            self = updated
        } catch {
            try? files.moveItem(at: dest, to: staging)
            try? floorplan().write(to: directory.appendingPathComponent("floorplan.svg"),
                                   atomically: true, encoding: .utf8)
            throw error
        }
    }

    func floorplan() -> String {
        var paths = [String]()
        var xs = [Float](), zs = [Float]()
        func segment(_ el: ScanElement, color: String, thickness: Float) {
            let dx = cos(el.yaw) * el.w / 2, dz = -sin(el.yaw) * el.w / 2
            xs += [el.x - dx, el.x + dx]
            zs += [el.z - dz, el.z + dz]
            paths.append("<path d=\"M \(el.x-dx) \(el.z-dz) L \(el.x+dx) \(el.z+dz)\" stroke=\"\(color)\" stroke-width=\"\(thickness)\"/>")
        }
        for room in rooms {
            for obj in room.objects {
                paths.append("<rect x=\"\(-obj.w/2)\" y=\"\(-obj.d/2)\" width=\"\(obj.w)\" height=\"\(obj.d)\" transform=\"translate(\(obj.x) \(obj.z)) rotate(\(-obj.yaw*180 / .pi))\" fill=\"#e4dfd6\"/>")
            }
        }
        for el in rooms.flatMap(\.walls) { segment(el, color: "#343841", thickness: 0.09) }
        for el in rooms.flatMap(\.openings) {
            segment(el, color: "white", thickness: 0.12)
            segment(el, color: el.kind == "window" ? "#1f85ae" : "#bc7629", thickness: 0.035)
        }
        for (r, room) in rooms.enumerated() {
            for (i, photo) in room.photos.enumerated() where photo.transform.count == 16 {
                let t = photo.transform
                paths.append("<g transform=\"translate(\(t[12]) \(t[14]))\"><circle r=\"0.12\" fill=\"#275965\"/><text font-size=\"0.09\" text-anchor=\"middle\" y=\"0.032\" fill=\"white\">\(r+1).\(i+1)</text></g>")
            }
        }
        let x = (xs.min() ?? 0) - 0.35, z = (zs.min() ?? 0) - 0.35
        let w = (xs.max() ?? 0) - x + 0.35, d = (zs.max() ?? 0) - z + 0.35
        return """
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="\(Int(1200*d/w))" viewBox="\(x) \(z) \(w) \(d)">
        <rect width="\(w)" height="\(d)" x="\(x)" y="\(z)" fill="white"/>
        \(paths.joined(separator: "\n"))
        </svg>
        """
    }

    static func library() throws -> URL {
        let fm = FileManager.default
        var url = try fm.url(for: .applicationSupportDirectory, in: .userDomainMask,
                             appropriateFor: nil, create: true).appendingPathComponent("RoomScans")
        try fm.createDirectory(at: url, withIntermediateDirectories: true)
        var properties = URLResourceValues()
        properties.isExcludedFromBackup = true
        try url.setResourceValues(properties)
        return url
    }

    // NSFileCoordinator packages a directory as ZIP. Its temporary URL is
    // only valid inside the accessor, so copy before presenting the share sheet.
    static func archive(_ directory: URL) throws -> URL {
        let target = FileManager.default.temporaryDirectory
            .appendingPathComponent("AllLink-\(UUID().uuidString.prefix(8)).zip")
        var coordinationError: NSError?
        var result: Result<Void, Error>?
        NSFileCoordinator().coordinate(readingItemAt: directory, options: .forUploading,
                                       error: &coordinationError) { url in
            result = Result { try FileManager.default.copyItem(at: url, to: target) }
        }
        if let error = coordinationError { throw error }
        guard let result else { throw CocoaError(.fileReadUnknown) }
        try result.get()
        return target
    }
}
