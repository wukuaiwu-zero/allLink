// Executable macOS fixture, no camera or private data.
import Foundation
import CoreGraphics
import ImageIO

@main
struct PackageTest {
    static func main() throws {
        let fm = FileManager.default
        let tmp = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let folder = tmp.appendingPathComponent("Example")
        defer { try? fm.removeItem(at: tmp) }
        var scan = ScanPackage()
        func part(_ kind: String, _ x: Float, _ y: Float, _ z: Float, _ w: Float,
                  _ h: Float, _ yaw: Float = 0, depth: Float = 0) -> ScanElement {
            ScanElement(id: UUID().uuidString, kind: kind, x: x, y: y, z: z, w: w, h: h,
                        d: depth, yaw: yaw, confidence: "high")
        }
        for n in 0...1 {
            let x = Float(n * 4), id = UUID().uuidString
            let staging = tmp.appendingPathComponent(id)
            try fm.createDirectory(at: staging, withIntermediateDirectories: true)
            let walls = [
                part("wall", x, 0, -2, 4, 2.9), part("wall", x, 0, 2, 4, 2.9),
                part("wall", x - 2, 0, 0, 4, 2.9, .pi/2), part("wall", x + 2, 0, 0, 4, 2.9, .pi/2)
            ]
            var door = part("door", 2, -0.4, 0, 0.94, 2.1, .pi/2)
            door.parent = walls[3].id
            let opening = n == 0 ? door : part("window", 6, 0.1, 0, 2, 1.5, .pi/2)
            let item = part(n == 0 ? "sofa" : "bed", x, -1, -0.7, 1.9, 0.9, depth: n == 0 ? 0.9 : 2)
            let pose: [Float] = [1,0,0,0,0,1,0,0,0,0,1,0,x,0.1,1,1]
            let photo = ScanPhoto(path: id + "/photo-001.jpg", transform: pose,
                intrinsics: [180,0,0,0,180,0,128,80,1], width: 256, height: 160, orientation: 1, timestamp: 42)
            let ctx = CGContext(data: nil, width: 256, height: 160, bitsPerComponent: 8, bytesPerRow: 0,
                space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
            ctx.setFillColor(red: 0.92, green: 0.9, blue: 0.85, alpha: 1)
            ctx.fill(CGRect(x: 0, y: 0, width: 256, height: 160))
            ctx.setFillColor(red: n == 0 ? 0.1 : 0.72, green: 0.42, blue: n == 0 ? 0.45 : 0.18, alpha: 1)
            ctx.fill(CGRect(x: 32, y: 16, width: 192, height: 128))
            ctx.clear(CGRect(x: 48, y: 32, width: 160, height: 96))
            let dest = CGImageDestinationCreateWithURL(staging.appendingPathComponent("photo-001.jpg") as CFURL,
                "public.jpeg" as CFString, 1, nil)!
            CGImageDestinationAddImage(dest, ctx.makeImage()!, nil)
            precondition(CGImageDestinationFinalize(dest))
            let room = ScanRoom(id: id, name: n == 0 ? "客厅" : "主卧", walls: walls,
                openings: [opening], objects: [item],
                floors: [[[x-2,-2],[x+2,-2],[x+2,2],[x-2,2]]], photos: [photo])
            try scan.append(room, staging: staging, to: folder)
        }
        let loaded = try ScanPackage.read(folder)
        precondition(loaded.rooms.count == 2 && loaded.photoCount == 2)
        precondition(loaded.floorplan().contains("2.1</text>"))
        let zip = try ScanPackage.archive(folder)
        defer { try? fm.removeItem(at: zip) }
        let output = URL(fileURLWithPath: CommandLine.arguments[1])
        try fm.copyItem(at: zip, to: output)
        print("PASS · \(output.path)")
    }
}
