#if !targetEnvironment(simulator)
import ARKit
import AVFoundation
import CoreImage
import ImageIO
import RoomPlan
#endif
import UIKit
import WebKit

// The web page can request presentation, never retrieve photos, file paths or frames.
final class ScanBridge: NSObject, WKScriptMessageHandler {
    weak var owner: UIViewController?
    static let homeKey = "home-project"

    @MainActor static func displaySelection(in webView: WKWebView, open: Bool) {
        guard webView.url?.standardizedFileURL == Bundle.main.url(forResource: "AllLink", withExtension: "html")?.standardizedFileURL else { return }
        let payload = UserDefaults.standard.string(forKey: homeKey).flatMap { id -> String? in
            guard UUID(uuidString: id) != nil,
                  let url = try? ScanPackage.library().appendingPathComponent(id),
                  var project = try? ScanPackage.read(url) else { return nil }
            for index in project.rooms.indices { project.rooms[index].photos = [] }
            guard let data = try? JSONEncoder().encode(project) else { return nil }
            return String(data: data, encoding: .utf8)
        }
        webView.callAsyncJavaScript("window.allLinkHomePlan?.(payload, open)",
            arguments: ["payload": payload ?? "", "open": open], in: nil, in: .page, completionHandler: nil)
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let owner, owner.presentedViewController == nil,
              message.frameInfo.isMainFrame, message.body as? String == "open",
              let source = message.webView?.url, source.isFileURL,
              source.standardizedFileURL == Bundle.main.url(forResource: "AllLink", withExtension: "html")?.standardizedFileURL
        else { return }
        let library = ScanLibrary(style: .insetGrouped)
        library.viewer = message.webView
        let nav = UINavigationController(rootViewController: library)
        nav.modalPresentationStyle = .fullScreen
        owner.present(nav, animated: true)
    }
}

private extension UIViewController {
    func notice(_ text: String, settings: Bool = false) {
        let alert = UIAlertController(title: "扫描我的家", message: text, preferredStyle: .alert)
        if settings {
            alert.addAction(UIAlertAction(title: "打开设置", style: .default) { _ in
                if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
            })
        }
        alert.addAction(UIAlertAction(title: "知道了", style: .cancel))
        present(alert, animated: true)
    }
}

final class ScanLibrary: UITableViewController {
    weak var viewer: WKWebView?
    private var entries: [(URL, ScanPackage)] = []
    private var exporting = false
    #if targetEnvironment(simulator)
    private let supported = false
    #else
    private let supported = RoomCaptureSession.isSupported
    #endif

    override func viewDidLoad() {
        super.viewDidLoad()
        title = "扫描我的家"
        navigationItem.rightBarButtonItem = UIBarButtonItem(systemItem: .done, primaryAction: UIAction(title: "完成") {
            [weak self] _ in self?.dismiss(animated: true)
        })
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        do {
            let files = try FileManager.default.contentsOfDirectory(at: ScanPackage.library(),
                includingPropertiesForKeys: nil, options: .skipsHiddenFiles)
            entries = files.compactMap { url -> (URL, ScanPackage)? in
                guard let scan = try? ScanPackage.read(url) else { return nil }
                return (url, scan)
            }.sorted { $0.1.created > $1.1.created }
            tableView.reloadData()
        } catch { notice(error.localizedDescription) }
    }

    override func numberOfSections(in tableView: UITableView) -> Int { 2 }

    override func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
        section == 0 ? 1 : entries.count
    }

    override func tableView(_ tableView: UITableView, titleForHeaderInSection section: Int) -> String? {
        section == 0 ? "现场采集" : "本机项目 · \(entries.count)"
    }

    override func tableView(_ tableView: UITableView, titleForFooterInSection section: Int) -> String? {
        if section == 1 {
            return "点项目可在首页查看 3D 户型，或导出包含平面图、房间数据和所拍照片的 ZIP。仅向信任的人分享。左滑可删除本机项目。"
        }
        if !supported { return "当前设备不支持 RoomPlan。请使用带激光雷达的 iPhone 或 iPad。" }
        let multiple: String
        if #available(iOS 17.0, *) {
            multiple = "同层多个房间请在一次扫描中逐间完成，保持相机连续跟踪。"
        } else { multiple = "当前系统支持单间扫描，连续扫描多个房间需要 iOS 17 或更高版本。" }
        return "拉开窗帘，在光线充足时慢慢沿墙移动。对准门板、柜体等细节拍照，避开人脸和私人物品。\n\n" + multiple + " 扫描结果仅保存在本机，关键尺寸请复测。"
    }

    override func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = UITableViewCell(style: .subtitle, reuseIdentifier: nil)
        var content = cell.defaultContentConfiguration()
        if indexPath.section == 0 {
            content.text = supported ? "开始扫描" : "需要激光雷达"
            content.image = UIImage(systemName: "viewfinder")
            content.textProperties.color = supported ? .systemBlue : .secondaryLabel
            cell.selectionStyle = supported ? .default : .none
        } else {
            let scan = entries[indexPath.row].1
            let date = ISO8601DateFormatter().date(from: scan.created)?.formatted() ?? scan.created
            content.text = scan.rooms.map(\.name).joined(separator: " · ")
            content.secondaryText = "\(date)   \(scan.rooms.count) 间 · \(scan.photoCount) 张照片"
            content.image = UIImage(systemName: "square.and.arrow.up")
            cell.accessoryType = .disclosureIndicator
        }
        cell.contentConfiguration = content
        return cell
    }

    override func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        tableView.deselectRow(at: indexPath, animated: true)
        guard !exporting else { return }
        if indexPath.section == 1 {
            let (directory, project) = entries[indexPath.row]
            let actions = UIAlertController(title: project.rooms.map(\.name).joined(separator: " · "),
                                            message: nil, preferredStyle: .alert)
            actions.addAction(UIAlertAction(title: "首页看 3D", style: .default) { [weak self] _ in
                guard let self, let viewer = self.viewer else { return }
                UserDefaults.standard.set(project.id, forKey: ScanBridge.homeKey)
                self.dismiss(animated: true) { ScanBridge.displaySelection(in: viewer, open: true) }
            })
            actions.addAction(UIAlertAction(title: "导出 ZIP", style: .default) { [weak self] _ in
                self?.share(directory)
            })
            actions.addAction(UIAlertAction(title: "取消", style: .cancel))
            present(actions, animated: true)
            return
        }
        #if !targetEnvironment(simulator)
        guard supported else { return }
        Task {
            guard await AVCaptureDevice.requestAccess(for: .video) else {
                notice("需要相机权限来扫描房间和拍摄参考照片。", settings: true)
                return
            }
            guard view.window != nil, presentedViewController == nil else { return }
            let controller = RoomScanner()
            controller.modalPresentationStyle = .fullScreen
            present(controller, animated: true)
        }
        #endif
    }

    override func tableView(_ tableView: UITableView, canEditRowAt indexPath: IndexPath) -> Bool {
        indexPath.section == 1 && !exporting
    }

    override func tableView(_ tableView: UITableView, commit editingStyle: UITableViewCell.EditingStyle,
                            forRowAt indexPath: IndexPath) {
        guard editingStyle == .delete, !exporting else { return }
        let alert = UIAlertController(title: "删除整个项目？", message: "包括房间数据和本机参考照片，删除后无法恢复。", preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "取消", style: .cancel))
        alert.addAction(UIAlertAction(title: "删除", style: .destructive) { [weak self] _ in
            guard let self else { return }
            do {
                try FileManager.default.removeItem(at: self.entries[indexPath.row].0)
                if UserDefaults.standard.string(forKey: ScanBridge.homeKey) == self.entries[indexPath.row].1.id {
                    UserDefaults.standard.removeObject(forKey: ScanBridge.homeKey)
                    if let viewer = self.viewer { ScanBridge.displaySelection(in: viewer, open: false) }
                }
                self.entries.remove(at: indexPath.row)
                self.tableView.reloadData()
            } catch { self.notice(error.localizedDescription) }
        })
        present(alert, animated: true)
    }

    private func share(_ directory: URL) {
        exporting = true
        title = "正在整理照片与模型…"
        navigationItem.rightBarButtonItem?.isEnabled = false
        Task {
            defer {
                exporting = false
                title = "扫描我的家"
                navigationItem.rightBarButtonItem?.isEnabled = true
            }
            do {
                let zip = try await Task.detached { try ScanPackage.archive(directory) }.value
                let sheet = UIActivityViewController(activityItems: [zip], applicationActivities: nil)
                sheet.popoverPresentationController?.barButtonItem = navigationItem.rightBarButtonItem
                sheet.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: zip) }
                present(sheet, animated: true)
            } catch { notice("导出失败，项目仍在本机。\n" + error.localizedDescription) }
        }
    }
}

#if !targetEnvironment(simulator)
private extension ScanRoom {
    init(capture: CapturedRoom, id: String, name: String, photos: [ScanPhoto]) {
        func element(_ key: UUID, _ kind: String, _ matrix: simd_float4x4,
                     _ size: SIMD3<Float>, _ quality: CapturedRoom.Confidence) -> ScanElement {
            let p = matrix.columns.3, axis = matrix.columns.0
            return ScanElement(id: key.uuidString, kind: kind, x: p.x, y: p.y, z: p.z,
                               w: size.x, h: size.y, d: size.z, yaw: atan2(-axis.z, axis.x),
                               confidence: String(describing: quality))
        }
        func surface(_ s: CapturedRoom.Surface, _ kind: String) -> ScanElement {
            var el = element(s.identifier, kind, s.transform, s.dimensions, s.confidence)
            if #available(iOS 17.0, *) { el.parent = s.parentIdentifier?.uuidString }
            return el
        }
        var footprints = [[[Float]]]()
        if #available(iOS 17.0, *) {
            for floor in capture.floors where floor.polygonCorners.count >= 3 {
                footprints.append(floor.polygonCorners.map { corner in
                    let world = floor.transform * SIMD4<Float>(corner, 1)
                    return [world.x, world.z]
                })
            }
        }
        let doors = capture.doors.map { surface($0, "door") }
        let windows = capture.windows.map { surface($0, "window") }
        let gaps = capture.openings.map { surface($0, "opening") }
        self.init(id: id, name: name,
                  walls: capture.walls.map { surface($0, "wall") }, openings: doors + windows + gaps,
                  objects: capture.objects.map {
                      element($0.identifier, String(describing: $0.category), $0.transform,
                              $0.dimensions, $0.confidence)
                  }, floors: footprints, photos: photos)
    }
}

private final class RoomScanner: UIViewController, RoomCaptureViewDelegate {
    private enum Phase { case ready, capturing, processing, review, closed }
    private var phase = Phase.ready
    private let capture = RoomCaptureView(frame: .zero)
    private let status = UILabel()
    private let camera = UIButton(configuration: .tinted())
    private let action = UIButton(configuration: .filled())
    private let exit = UIButton(configuration: .plain())
    private let context = CIContext()
    private var project = ScanPackage()
    private var roomID = UUID().uuidString
    private var roomName = ""
    private var photos = [ScanPhoto]()
    private var staging: URL { FileManager.default.temporaryDirectory.appendingPathComponent(roomID) }
    private var canContinue: Bool {
        if #available(iOS 17.0, *) { return project.rooms.count < 64 }
        return false
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        capture.delegate = self
        status.font = .preferredFont(forTextStyle: .subheadline)
        status.textAlignment = .center
        status.numberOfLines = 0
        status.text = "请给第一个房间命名"
        camera.setTitle("拍照", for: .normal)
        camera.configuration?.image = UIImage(systemName: "camera")
        camera.configuration?.imagePadding = 6
        camera.isEnabled = false
        camera.addTarget(self, action: #selector(snapshot), for: .touchUpInside)
        action.setTitle("开始扫描", for: .normal)
        action.addTarget(self, action: #selector(advance), for: .touchUpInside)
        exit.setTitle("结束", for: .normal)
        exit.addTarget(self, action: #selector(leave), for: .touchUpInside)
        let controls = UIStackView(arrangedSubviews: [exit, camera, action])
        controls.spacing = 8
        controls.distribution = .fillProportionally
        let stack = UIStackView(arrangedSubviews: [status, capture, controls])
        stack.axis = .vertical
        stack.spacing = 10
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: area.topAnchor, constant: 6),
            stack.bottomAnchor.constraint(equalTo: area.bottomAnchor, constant: -8),
            stack.leadingAnchor.constraint(equalTo: area.leadingAnchor, constant: 10),
            stack.trailingAnchor.constraint(equalTo: area.trailingAnchor, constant: -10),
            controls.heightAnchor.constraint(greaterThanOrEqualToConstant: 48)
        ])
        status.setContentHuggingPriority(.required, for: .vertical)
        controls.setContentHuggingPriority(.required, for: .vertical)
        NotificationCenter.default.addObserver(self, selector: #selector(interrupted),
            name: UIApplication.didEnterBackgroundNotification, object: nil)
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if phase == .ready && presentedViewController == nil { chooseName() }
    }

    private func chooseName() {
        let prompt = UIAlertController(title: "第 \(project.rooms.count + 1) 个房间",
            message: "站在房间里，沿墙缓慢转动手机。每个细节都可以单独拍照。", preferredStyle: .alert)
        let fallback = "房间 \(project.rooms.count + 1)"
        prompt.addTextField { field in field.placeholder = "例如，客厅" }
        prompt.addAction(UIAlertAction(title: "取消", style: .cancel))
        prompt.addAction(UIAlertAction(title: "开始扫描", style: .default) { [weak self, weak prompt] _ in
            guard let self, self.phase == .ready || self.phase == .review else { return }
            let text = prompt?.textFields?.first?.text?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            self.roomName = text.isEmpty ? fallback : String(text.prefix(36))
            self.begin()
        })
        present(prompt, animated: true)
    }

    private func begin() {
        roomID = UUID().uuidString
        photos = []
        do {
            try FileManager.default.createDirectory(at: staging, withIntermediateDirectories: true)
        } catch { notice(error.localizedDescription); return }
        phase = .capturing
        action.setTitle("完成本间", for: .normal)
        exit.setTitle("退出", for: .normal)
        camera.isEnabled = true
        status.text = "\(roomName) · 请扫到每面墙、门窗和家具"
        capture.captureSession.run(configuration: .init())
    }

    @objc private func snapshot() {
        guard photos.count < 512 else {
            status.text = "本间已拍 512 张，请完成本间后继续。"
            return
        }
        guard phase == .capturing, let frame = capture.captureSession.arSession.currentFrame,
              case .normal = frame.camera.trackingState else {
            status.text = "正在定位，请慢慢移动后再拍照"
            return
        }
        let orientation: CGImagePropertyOrientation
        switch view.window?.windowScene?.interfaceOrientation {
        case .landscapeLeft: orientation = .down
        case .landscapeRight: orientation = .up
        case .portraitUpsideDown: orientation = .left
        default: orientation = .right
        }
        let image = CIImage(cvPixelBuffer: frame.capturedImage).oriented(orientation)
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let data = context.jpegRepresentation(of: image, colorSpace: space) else {
            status.text = "照片处理失败，请重试"
            return
        }
        let filename = String(format: "photo-%03d.jpg", photos.count + 1)
        do {
            try data.write(to: staging.appendingPathComponent(filename), options: .atomic)
            let pose = frame.camera.transform, k = frame.camera.intrinsics
            let matrix = (0..<4).flatMap { c in (0..<4).map { pose[c][$0] } }
            let intrinsics = (0..<3).flatMap { c in (0..<3).map { k[c][$0] } }
            photos.append(ScanPhoto(path: roomID + "/" + filename, transform: matrix, intrinsics: intrinsics,
                width: CVPixelBufferGetWidth(frame.capturedImage), height: CVPixelBufferGetHeight(frame.capturedImage),
                orientation: orientation.rawValue, timestamp: frame.timestamp))
            status.text = "\(roomName) · 已拍 \(photos.count) 张，完成本间后保存"
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        } catch { notice("照片未保存。\n" + error.localizedDescription) }
    }

    @objc private func advance() {
        switch phase {
        case .ready, .review: chooseName()
        case .capturing:
            phase = .processing
            camera.isEnabled = false
            action.isEnabled = false
            exit.isEnabled = false
            status.text = "正在生成模型与平面图…"
            if #available(iOS 17.0, *) { capture.captureSession.stop(pauseARSession: false) }
            else { capture.captureSession.stop() }
        default: break
        }
    }

    func captureView(shouldPresent roomDataForProcessing: CapturedRoomData, error: Error?) -> Bool {
        if let error {
            Task { @MainActor in self.fail(error.localizedDescription) }
            return false
        }
        return true
    }

    func captureView(didPresent processedResult: CapturedRoom, error: Error?) {
        Task { @MainActor in
            guard self.phase == .processing else { return }
            if let error { self.fail(error.localizedDescription); return }
            self.commit(processedResult)
        }
    }

    private func commit(_ result: CapturedRoom) {
        guard result.walls.count >= 3 else { fail("墙体不足，请扫完整个房间。"); return }
        let room = ScanRoom(capture: result, id: roomID, name: roomName, photos: photos)
        do {
            let directory = try ScanPackage.library().appendingPathComponent(project.id)
            try JSONEncoder().encode(result).write(to: staging.appendingPathComponent("roomplan.json"), options: .atomic)
            var modelWarning = ""
            do { try result.export(to: staging.appendingPathComponent("model.usdz")) }
            catch { modelWarning = "\nUSDZ 未生成，已保留房间数据。" }
            try project.append(room, staging: staging, to: directory)
            phase = .review
            camera.isEnabled = false
            action.isEnabled = true
            action.isHidden = !canContinue
            action.setTitle("扫下一间", for: .normal)
            exit.setTitle("完成项目", for: .normal)
            exit.isEnabled = true
            status.text = "已保存 \(roomName) · \(room.walls.count) 面墙 · \(room.openings.count) 处门窗及开口 · \(photos.count) 张照片" + modelWarning
                + (canContinue ? "\n保持镜头朝向室内，走到相邻房间继续扫描。" : "")
        } catch { fail("当前房间保存失败。\n" + error.localizedDescription) }
    }

    private func fail(_ reason: String) {
        guard phase != .closed else { return }
        finish()
        status.text = reason + (project.rooms.isEmpty ? "\n请返回重试。" : "\n此前已完成的房间仍保存在本机。")
    }

    @objc private func interrupted() {
        if phase != .closed { fail("跟踪已中断，不能再共用本次坐标。") }
    }

    private func finish() {
        let wasRunning = phase == .capturing
        phase = .closed
        capture.delegate = nil
        if wasRunning { capture.captureSession.stop() }
        capture.captureSession.arSession.pause()
        try? FileManager.default.removeItem(at: staging)
        action.isHidden = true
        camera.isHidden = true
        exit.isEnabled = true
        exit.setTitle("返回项目列表", for: .normal)
    }

    @objc private func leave() {
        if phase == .capturing {
            let alert = UIAlertController(title: "放弃当前房间和本间照片？",
                message: "此前完成的房间仍会保留。", preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "继续扫描", style: .cancel))
            alert.addAction(UIAlertAction(title: "放弃本间并退出", style: .destructive) { [weak self] _ in
                self?.finish()
                self?.dismiss(animated: true)
            })
            present(alert, animated: true)
        } else { finish(); dismiss(animated: true) }
    }
}
#endif
