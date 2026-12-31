# AllLink 0.1.12 · 家庭中枢预览版

仓库包含五个平台的客户端、家庭中枢和网页管理端。Android 使用 Kotlin 原生界面，macOS 和 iOS 使用 Swift 原生界面。Windows 和 HarmonyOS 目前仍加载内置网页。首次打开就是可操作的体验家庭，离线演示无需安装 Python、配置大模型或提供厂商账号。

## 版本维护

每轮改动按补丁版本递增一次。打包前执行 `python3 scripts/version.py --bump`，同步各端版本、构建号和离线缓存，再运行 `python3 scripts/package.py`。用 `python3 scripts/version.py` 检查一致性。完成测试后提交并推送当前分支，构建产物留在仓库外。

## Mac 和 iPhone 原生版

macOS 13 和 iOS 16 起使用 SwiftUI、Canvas 和 RealityKit。两端共用 `clients/apple` 下的 Swift 代码、`clients/shared/demo.json` 和客厅图。Mac 使用侧边栏，支持 ⌘1 至 ⌘5 切换页面、⌘R 刷新和 ⌘K 连接中枢。iPhone 使用底部标签栏和系统扫描视图。外观可跟随系统或指定深浅色。

从旧版升级后，原网页的配对信息、体验家庭修改和本地历史不会自动迁移。请重新连接中枢，勾选记住配对后，地址与密钥保存在本机钥匙串。设备、场景和事件仍由中枢保存。原 iOS 扫描项目、参考照片及首页项目选择沿用本机存储。

- 手机完成扫描后导出 ZIP，在 Mac 首页选择「导入扫描包」。支持 Android、iOS 的 AllLinkScan v1 ZIP 和独立的 scan.json。只读取最多 8 MB 的清单，几何信息存在本机，不解压照片。iPhone 也能在设置中导入独立 JSON。导入会替换当前户型视图，设置中「恢复示例」清除本地导入副本，不删除源文件。
- 点击房间或房间名聚焦，点「全屋」复位。平面图可以拖动平移，3D 可以拖动旋转、俯仰，两者都支持双指缩放和加减按钮。没有 Metal 时使用平面图。旧扫描缺少地面轮廓时，按墙端点估算轮廓，复杂凹角和尺寸需现场复核。
- 体验家庭离线运行，可控制设备、编辑场景、调整房间、确认管家指令和查看记录。真实配对后支持只读状态、定时场景和电脑音箱发现。默认保留本机扫描，管理员可主动共享户型几何。

## 安卓原生版

Android 从 0.1.10 起使用 Kotlin、Jetpack Compose、原生 Canvas 和 Filament。应用通过 HTTP 与 WebSocket 连接家庭中枢，断开连接后可以在本机使用体验家庭。相机测绘继续使用 Camera2 和方向传感器，扫描项目及照片仍在应用的私有目录中。

- 从旧版本覆盖更新时请保留应用数据，使用相同签名。原生版会读取已保存的扫描项目和已选择的首页户型。原网页的配对密钥、体验家庭编辑、历史及外观设置不会自动迁移。若曾连接中枢，请重新配对。中枢上的设备和场景仍由中枢保存。
- 手机预览包在 `clients/android` 下运行 `./gradlew :app:assemblePreview :app:testDebugUnitTest :app:lintDebug`。回仓库根目录运行 `python3 scripts/verify_android.py`，检查版本、资源、渲染库及编译代码是否含有网页或 WebView 引用。预览版使用本机调试签名和 R8 精简，适合本机覆盖更新，不用于应用商店。
- 安卓工程从仓库读取客厅图，共享的 `clients/shared/demo.json` 与 Android 专用的 `icons.json` 分别是演示数据和矢量路径。更新公用素材时可运行 `python3 scripts/android_assets.py` 同步它们。安卓正常构建无需生成 HTML。原生三维材质源在 `clients/android/materials/plan.mat`，使用 Filament 1.56.0 的材质编译工具生成 `plan.filamat`。
- 原生版支持平面图、立体剖视、单间查看、缩放旋转和按房间筛选设备。低墙剖视中会显示已绑定的设备和点位，可点选打开设备面板。请用真实房间复测尺寸。

## 首页户型

首页可切换「实景」「2D 平面」「3D 户型」。实景沿用内置客厅图。没有选择本机项目或共享户型时，平面图和立体图会明确显示「示例户型」。安卓点首页「扫描」进入本机项目，保存房间后点「首页看 3D」。iOS 点项目后选择同名操作。可以继续使用原来的 ZIP 导出。

- Android 和网页端的三维视图单指旋转和俯仰，两指缩放、平移。平面图支持单指平移和两指缩放。可用加减、复位和展开按钮。点房间、名称或下方房间按钮单独查看，点「全屋」返回。安卓使用原生 OpenGL ES 渲染。网页端没有 WebGL 时自动转为平面图。
- Android 和网页端单间显示估算面积、层高，按同名房间筛选已有设备。已绑定的设备可在 2D 和 3D 中点选，面板按当前实体的控制能力展示。为看清室内，3D 采用低墙剖视，墙厚和家具外形仅为示意。
- 从手机扫描项目列表选择户型时只记录选中项目编号和视图偏好，重开时读取本机户型。本机导入不会自动共享，主动发布只发送几何和设备绑定，不含照片或相机信息。删除当前项目会清除选择。浏览器的「导入」可选解压后的 scan.json 或单间 roomplan.json（8 MB 以内），会替换本浏览器上次导入的几何数据。选「移除户型」清除，不影响源文件。
- 网页端的几何解析、墙体开口、家具网格由 Smart Home 3D Studio 提供。可在已安装依赖的同级 smart-home-3d-studio 目录就绪后，在 AllLink 运行 `node scripts/sync-studio.cjs` 更新 `static/assets/studio.js`，其中包含 earcut 的 ISC 许可。正常打包和离线运行直接用仓库内副本。打包后执行 `node tests/space.cjs` 和 `TEST_BROWSER=webkit node tests/space.cjs` 测试首页。

## 扫描我的家

### 安卓定点测绘

在安卓客户端打开「设置 → 家庭空间 → 扫描与导出」。支持后置相机和旋转向量传感器，无需安装 ARCore。测绘基于固定站位的方向和高度，门窗、家具需要手动瞄准标记。相机仅在进入扫描时请求权限。

1. 选择能看清房间所有墙脚的位置，量出后置镜头中心距地面高度，按厘米填写。手机竖持，保持镜头位置和高度稳定，以镜头为轴转动，避免边走边扫。镜头高度填写不准会影响全部尺寸。凹角看不清的区域请分开采集。
2. 用准星对准墙角和地面交点，点「标墙角」。沿同一方向绕一圈，最后一个角点标好后直接点「闭合」，无需再次标记起点。顶部可以撤销。切到后台会中断方向跟踪。
3. 闭合后可先点「调墙角」，拖动绿点微调。正交户型可用「直角校正」预览平行和垂直的墙线，点「应用」确认，支持撤销。斜墙请保留原形。标记门窗或家具后要先撤销对应标记才能再调墙角。随后可测层高、标门窗和添加家具。门窗先瞄准一侧底角再瞄准另一侧上角。家具瞄准正面底边中点，选择类别、平行墙面和尺寸。照片记录当前镜头朝向，照片本身不参与自动识别。
4. 点「完成本间」核对轮廓、层高和面积，可以选择一面墙输入实测长度等比校正。保存后项目在本机，卸载会清除。相邻房间在列表点「扫下一间」，选择连接门，在新房间标出同一扇门，保存前确认对应关系。每间重新测量相机高度，避免累计偏差。
5. 点「导出 ZIP」选择存放位置。ZIP 包含 `scan.json`、`floorplan.svg` 和参考 JPEG，采用 AllLinkScan v1，以米为单位，Y 轴向上。使用 Smart Home 3D Studio 的「户型识别 → 扫描我的家」载入。定点测绘的结果为估算值，施工和订购前请现场复测。导出的文件含住宅信息，请谨慎分享。

在 `clients/android` 运行 `./gradlew :app:testDebugUnitTest` 验证测距、闭合、门窗、拼接、家具定位和校正。真机验收建议选一间已知尺寸的房间，核对另一面墙、门宽和相机方向。

### iOS 激光雷达扫描

在 iOS 客户端点首页「扫描」或打开「设置 → 户型与扫描 → 扫描我的家」。使用带激光雷达的 iPhone 或 iPad，允许相机访问，输入房间名，缓慢扫过墙角、门窗和家具。点「拍照」记录需要参考的门板、柜体等细节，点「完成本间」保存。iOS 17 及以上可在同一次跟踪中移步相邻房间，点「扫下一间」。iOS 16 支持单间。切后台或退出会结束本次跟踪，未完成的房间及其照片不会保存。

点「完成项目」，再点本机项目，选择「导出 ZIP」并存储到文件或隔空投送。ZIP 可导入 Smart Home 3D Studio 的户型面板。也可以解压，查看平面图 `floorplan.svg`、`scan.json` 和各房间的 `roomplan.json`、`model.usdz`（生成成功时）、`photo-*.jpg`。平面图的蓝线为窗，橙线为门或开口，照片编号按房间和拍摄顺序排列。原始模型和照片保存在本机，主动共享只上传几何与设备定位。导出包含住宅布局及影像，请检查接收方。左滑删除本机项目不影响已导出的副本。

数据约定为 `AllLinkScan` v1，单位米，ARKit 右手世界坐标，Y 向上。每个房间包含墙、门窗及开口、物件、可用时的地面轮廓和照片。物件位置取中心，宽度方向为 (cos(yaw), 0, -sin(yaw))，yaw 使用弧度。照片记录原始相机到世界的列主序矩阵、内参、原始分辨率和 JPEG 已应用的 EXIF 旋转。照片作为建模参考。遮挡、玻璃或跟踪漂移可能影响结果，尺寸和位置请现场复核。

在 Mac 上运行 `swiftc clients/ios/ScanPackage.swift tests/scan-package.swift -o build/scan-fixture && build/scan-fixture build/sample.zip` 可生成合成双房间测试包，输出文件名需未被占用。模拟器只测试入口及不支持设备提示。真机验收时请拍照，跨门连续扫描两间房，重新打开项目列表并导出，核对门洞、位置、照片和实测尺寸。

## Liquid Glass 外观

首页使用随包提供的 AI 生成客厅图，灯光、窗帘、制冷和观影状态会影响画面明暗与色调。首页读取分配到「客厅」的温湿度传感器，温度也可取自空调的当前温度，没有可用读数时隐藏对应指标。在线设备数排除场景、不可用及状态未知的实体。

点击右上角的月亮或太阳即可切换主题，也可以在「设置 → 外观」中选择「跟随系统」。设备开关、房间选择和面板开合采用弹簧动画，系统开启减少动态效果后会直接切换。主题和材质偏好仅保存在本机。在「设置 → 外观 → 材质」切换默认的液态玻璃与可选的磨砂玻璃。

- Android 手机接入原生浮动导航，支持拖动选项。启用触摸探索或较大字体时使用 Compose 无障碍导航。原生部分取自 liquid-glass-android 的 `c2c16d1`，源码与许可位于 `clients/android/app/src/main/java/dev/liquidglass/`。透明边缘允许点击穿透。
- Windows 版从 liquid-glass-windows 的 `0f3e481` 引入 `GlassSpring.cs`，由 C# 计算动画曲线并交给 WebView2 播放，许可在 `clients/windows/LiquidGlass-LICENSE`。保留现有 WinForms 容器。
- `static/assets/optics.js` 将 Android 的 `GlassShader.kt` 和 Windows 的 `GlassLens.hlsl` 中的液态光学计算移植到 WebGL。浮动导航采样浅色或深色背景，照片上的按钮采样客厅图对应位置，通过圆角距离场计算边缘折射、放大、色散和随指针移动的高光。正文和图标独立绘制。无 WebGL 时采用 Canvas 2D 分层采样，减少透明度模式下停用折射。
- Android 原生底栏随材质选择在 `LIQUID` 和 `FROSTED` 间切换。Android 13 及以上使用 AGSL 着色器，不支持时由原生库降级绘制。共享弹簧曲线位于 `static/assets/glass.js`，文件包含两套库随界面分发的 MIT 许可。

## 三分钟体验

1. 打开客户端或双击 `build/AllLink.html`。从 Git 获取源码时，请在项目根目录先运行 `python3 scripts/package.py`。
2. 体验家庭共有 24 台模拟设备，示例户型中预置 21 个点位。点一下「观影」试试，客厅主灯变为 15%，窗帘合拢，电视打开。再点「回家」还原日常照明。
3. 点设备名称调整参数或修改房间。场景页可新建、编辑或删除场景。管家支持「客厅主灯调到35%」「打开循环扇」「晚安」等单条指令，核对预览后再执行。动态保留最近 100 条操作。
4. 体验家庭保存在当前设备上。设置页可恢复初始状态。配对中枢后数据由中枢维护，断开连接会回到本机体验家庭。
5. 在 Mac 上双击 `手机预览.command` 或运行 `python3 scripts/preview.py --lan`，手机连同一个可信 Wi-Fi，浏览器打开终端显示的局域网地址。用完按 Control+C。此预览服务只提供界面和图标，不提供中枢 API。普通局域网 HTTP 预览需要服务保持运行。完整中枢页面在支持 Service Worker 的安全上下文中可缓存界面，设备状态和密钥不会放入该缓存。

## 设备模型库与户型绑定

1. 网页、Windows 和鸿蒙在「我的设备 → 模型库」查看全部模型。点单品查看厂商资料、尺寸和参数，拖动旋转。Android、iOS 和 Mac 可从体验家庭的设备详情查看单品。冰箱、洗衣机、水浸传感器在示例三间房以外，仍可从设备列表查看。
2. 网页管理端打开「2D 平面 → 布置设备」，选择实体和外观，点房间内放置或拖动已有标记，设置底部高度和旋转角。体验家庭点「保存布局」保存在本机。管理员连接中枢后点「保存并共享」会替换共享户型及定位，同时更新已定位设备的房间。移除定位会保留设备。打开「3D 户型」点设备标记可查看状态或控制。
3. 手机、Mac 可从设置切换本机和共享户型。管理员选择「共享本机户型」并确认，会用扫描或导入的几何替换原共享布局，需重新布置设备。建议先共享扫描结果，再用网页布置。其他端可跟随共享更新。取消共享不删除本机扫描项目。
4. 共享数据沿用 AllLinkScan v1 的米制坐标，Y 轴向上。每个绑定记录实体 ID、房间 ID、模型键、水平坐标 x/z、底高 base（米）和 yaw（弧度）。最多 64 个房间，每间一个 3 至 64 点的轮廓，最多 256 个绑定。中枢校验房间、点位、实体和版本号，遇到 409 请刷新最新布局后重新编辑。

首批选取 12 个品牌的 24 款产品，依据公开规格与外观制作轻量示意模型，按品类覆盖选样，未做销量排名。各地区和版本可能有差异，尺寸按安装方向归一为宽、深、高（毫米），机体、底座等口径见单品说明。模型仅用于可视化，不能用作安装图纸。模拟状态、房间和控制能力独立于厂商参数。给真实设备选择模型只改变外观，实际操作取决于 Home Assistant 提供的实体和权限。

源数据在 [core/catalog.json](core/catalog.json)，造型在 [device-models.js](static/assets/device-models.js)。在项目根目录依次运行 `python -m scripts.demo`、`node scripts/models.cjs`、`python3 scripts/package.py` 刷新体验数据、原生网格和网页包。单品 GLB、参数来源 CSV 和原始目录输出到 `build/models/`，可用 `node scripts/models.cjs --check` 核对尺寸和原生网格一致性。安装下文的 Playwright 和 Chromium 后运行 `node scripts/model-preview.cjs`，可以从独立离线会话导出图鉴、户型截图、布局样例和体验数据，并验证重新载入后的点位数。

## 启动家庭中枢

在项目根目录用 Python 3.12 运行，服务默认使用模拟家电。首次使用时可以按需将 `.env.example` 复制成 `.env`。已有配置请保留，并在启动前确认 `HA_MODE`。

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn core.main:app --host 127.0.0.1 --port 8000
```

浏览器打开 [本机中枢](http://127.0.0.1:8000/)，点击「体验家庭」输入配对密钥。未配置 `HUB_TOKEN` 时，第一次启动会把随机密钥写入服务器的 `.alllink/hub-token`。自定义时请使用随机的至少 16 位 ASCII 字符。请勿将密钥、真实配置或设备数据提交到仓库。

其他手机或电脑需要连接时，在可信局域网内将启动命令中的 127.0.0.1 改为 0.0.0.0，并在客户端使用运行中枢电脑的实际地址，例如 `http://192.168.1.10:8000`。HTTP、WS 为明文传输，请勿将端口映射到公网。管理员密钥具有全部权限，给家人请使用下方的成员邀请。开启「记住密钥」会保存在当前客户端的本地存储中。仅在私人设备上使用。断开连接会清除该端保存的密钥。

- 中枢通过 WebSocket 通知变化，各端按权限重新拉取状态。前台定时刷新作为补充，编辑中部分刷新会延后。断线提示后会自动重连，也可点「刷新」。不会自动重放控制指令。
- 每日定时采用中枢所在时区，单进程每 10 秒检查一次。同一天同一场景最多自动执行一次。服务停机错过执行分钟后不补执行。请只启用一个 Uvicorn worker。场景逐项执行，失败会列出具体设备，已执行的动作不回滚。
- Linux 盒子可用 `docker compose up --build`。需要创建 `.env`。示例使用 host 网络和本地数据目录，确认防火墙与容器时区。Mac 上测试局域网音箱建议直接运行 Python。
- HTTP 业务接口使用 `Authorization: Bearer <配对密钥>`，电脑代理仍需管理员密钥。界面和健康检查公开，`/api/v1/redeem` 使用一次性邀请码。`/ws/v1/changes` 通过首帧认证，只发送变化通知和心跳。API 结构见 [本地接口文档](http://127.0.0.1:8000/docs)。

## 第二阶段 · 接入与联调

### 局域网发现与家庭成员

- 在中枢的 `.env` 中指定本机局域网地址，例如 `HUB_ADVERTISE_IP=192.168.1.10`，将 `HUB_PORT` 设为与启动命令相同的端口，监听可达的局域网接口。留空地址时默认关闭广播。Android 通过 NSD、iPhone 和 Mac 通过 Bonjour 查找 `_alllink._tcp`，仅发布地址、端口和 API 版本等服务信息。请允许应用访问本地网络。跨网段或 Wi-Fi 隔离时可手填地址。
- 管理员使用网页「设置 → 家庭成员与扫码配对 → 邀请新成员」，填写手机可访问的中枢根地址、成员名称，选择只读或可操作、授权设备及是否共享全屋几何。允许查看户型时，对方可以看到所有房间，但只能看到授权设备的绑定。勾选前请核对。
- 用系统相机扫码，在浏览器确认加入，或把邀请链接粘贴到原生客户端的中枢地址栏。邀请码 3 分钟内仅能使用一次，重启中枢后未使用的邀请失效。为每台终端单独邀请，管理员可编辑或撤销权限。成员无法管理布局、查看全屋记录、执行全屋场景或调用管家、电脑及音箱管理接口。模拟和真实模式分别保存成员授权。

### 米家设备验收

先按 [小米官方 Home Assistant 集成说明](https://github.com/XiaoMi/ha_xiaomi_home) 在 Home Assistant 中确认设备在线。建议第一台只选可调光的灯，保持只读，使用下方 `--setup` 选择实际的 `light.*` 实体，用 `--watch` 对照米家 App 操作前后的亮度。中枢订阅 [Home Assistant 的状态变化事件](https://contributors.home-assistant.io/core/internals/websocket-api/)，连接恢复后会重新获取状态。核对手机和电脑的房间、点位、开关及亮度，断开网络后再恢复，检查两端显示是否一致。确认允许实控后再按下方步骤开启写入、调光并恢复原值。仓库测试仅使用本机模拟上游，现场接入和设备响应需真机验收。

### 接入工具

Mac 安装好上面的依赖后，双击项目根目录的 [设备联调.command](./设备联调.command)。选 1 只在内存中测试模拟空调与灯，不访问家庭网络。选 2 接入现有 Home Assistant。选 3 重读清单，选 4 观察单台设备的变化，选 5 仅在本机临时启动 Home Assistant 只读中枢。其他系统可以在项目根目录用同样的 Python 环境运行下列命令。

```bash
python -m scripts.ha_setup --demo
python -m scripts.ha_setup --setup
python -m scripts.ha_setup
python -m scripts.ha_setup --watch climate.living --seconds 60
```

### 第一次接入一台空调

1. 确认已有 Home Assistant 实例能在自己的面板上看到目标设备。只连接了 HomePod 时，需要另行确认现有桥接方式。AllLink 目前没有直接登录小米、美的或华为账号。
2. 运行 `--setup`，在中枢本机输入实例根地址和长期访问令牌。请在可信设备上输入，优先使用 HTTPS，切勿把令牌放入地址或聊天。工具会读取当前账号能看到的状态，展示支持的实体。只选目标空调的序号，核对清单后输入「保存」。直接回车退出不写文件。换令牌可用 `--setup --new-token`。
3. 保存会把地址、令牌、所选实体和只读开关写入当前目录的 `.env`，保留无关配置。环境变量优先。重新启动中枢，再用 **AllLink 配对密钥** 连接客户端。打开「设置 → 设备接入检查」，核对名称、实体 ID 和更新时刻。首次接入可点设备分配房间。前端不需要 Home Assistant 令牌。
4. 把示例 `climate.living` 换成清单中真实的 ID。启动 `--watch` 后用原厂 App 或面板调一次温度，再还原。工具每 2 秒读取一次，只打印初始值和变化，可能错过间隔内的短暂变化。如果没有变化，先在 Home Assistant 核对实体和上报。访问失败请检查地址、证书、端口及授权。
5. 确认确有控制需求后，核对 `HA_ENTITIES`、既有场景和定时，再将 `.env` 中的 `HA_READ_ONLY` 设为 `false`，按「启动家庭中枢」的常规命令重启。菜单选项 5 始终只读。可以先单独验证一次调温，核对设备面板、原厂 App 和 AllLink 后恢复原值。需要退回只读时改为 `true` 并重启。

### 能力与限制

- 工具默认只读接入。手工配置时 `HA_MODE=real` 需要 `HA_URL` 和 `HA_TOKEN`。旧配置省略 `HA_READ_ONLY` 时仍允许控制。用英文逗号分隔完整实体 ID，避免留空。留空将展示所有常规支持的实体。仅明确选中的门锁可读，禁止直接开锁。摄像头和车库门不提供控制。Home Assistant 场景可能间接操作多个设备，只选择确认过内容的场景。
- 空调按设备提供的能力显示开关、模式、目标温度范围和步长。调温不会额外发出开机或制冷指令。灯支持按能力调亮度、色温。窗帘支持开合、停止或定位。仅在确认 `open_cover` 对应上升、`close_cover` 对应下降后，把晾衣架的 `cover.*` ID 写入 `HA_DRYING_RACKS` 并加入设备清单，独立照明另选灯实体。不同厂商的具体型号要逐台验证。
- 中枢通过 [Home Assistant REST API](https://developers.home-assistant.io/docs/api/rest/) 下发单次服务请求，最多用约 3 秒核对回读。接口 `verification` 的 `matched` 表示平台状态与目标一致，不能证明物理动作完成。`pending` 表示暂未匹配，`unavailable` 表示无法回读，`accepted` 用于停止和上游场景等难以核对的动作。`unknown` 表示发送中断，结果未知。不会自动重发。执行记录保留下发时的判断，刷新设备可查看最新状态。
- Home Assistant 只读模式限制家电操作和场景执行。音箱与电脑有独立控制权限，即使模拟家电也可能控制真实设备。HomePod 兼容性取决于网络和授权，播报文本会发送至 Edge TTS。请仅在获得授权后操作。
- 管家支持「中央空调切换到制热」「中央空调调到24.5度」「客厅主灯色温调到4000K」等单条指令，使用完整设备名并核对预览。配置 `LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL` 后可选择模型处理。确认后会发送指令和设备信息给配置的服务，模型可调用工具。需要限制操作时请保留默认空密钥并关闭电脑代理。

### 可选的电脑代理

仅在确实要远程控制的电脑上启用，使用与中枢相同的 `HUB_TOKEN` 环境变量。控制端可触发静音、显示器休眠或锁屏、定时关机等操作。macOS 的显示器休眠是否锁屏取决于系统设置。Windows 请先将密钥放入当前进程环境，替换下面的示例 IP。

```bash
python -m pip install -r agents/requirements-agent.txt
export HUB_TOKEN="$(cat .alllink/hub-token)"
python agents/pc_agent.py --hub ws://127.0.0.1:8000 --id mac-mini --name "客厅 Mac"
```

```powershell
python -m pip install -r agents/requirements-agent.txt
python agents/pc_agent.py --hub ws://192.168.1.10:8000 --id windows-pc --name "书房电脑"
```

## 五端工程

网页界面在 `static/`，中枢在 `core/`，设备代理在 `agents/`。每次修改前端后，在仓库根目录运行 `python3 scripts/package.py`，生成独立 HTML，刷新 HarmonyOS 工程的内置资源。Android、iOS、macOS 构建无需这一步。

| 平台 | 工程和构建方式 |
| --- | --- |
| macOS 13+ | `clients/macos` 使用 SwiftUI、AppKit 和 RealityKit。在 Mac 执行 `scripts/macos.sh` 生成 `build/macos/AllLink.app`，同时支持 Intel 与 Apple Silicon。使用本地临时签名，未经公证。 |
| Android 8+ | `clients/android` 使用 Kotlin、Compose 和 Filament，需 JDK 17、Android SDK 34。执行 `./gradlew :app:assemblePreview`，产物在 `app/build/outputs/apk/preview/app-preview.apk`。 |
| Windows x64 | `clients/windows` 使用 WinForms 和 WebView2。安装 .NET 10 SDK 后执行 `dotnet publish clients/windows -c Release -o build/windows`。EXE 包含 .NET 运行库，系统需要 Edge WebView2 Runtime。 |
| iOS 16+ | `clients/ios` 使用 SwiftUI、UIKit、RealityKit 和 RoomPlan。在安装 Xcode 和 iOS SDK 的 Mac 上打开 `AllLink.xcodeproj`，选择 AllLink 和模拟器运行。也可从仓库根目录执行 `scripts/ios.sh`。真机需配置开发团队、可用的 Bundle ID 和签名。 |
| HarmonyOS | `clients/harmonyos` 使用 ArkTS Stage 和 ArkWeb，目标 API 15，最低 API 12。用 DevEco Studio 打开该目录，安装匹配的 SDK，同步项目，选择签名配置后构建和调试。在已配置 DevEco 的 Mac 上设置 `DEVECO_SDK_HOME` 和 `HVIGORW` 后也可运行 `scripts/harmonyos.sh`。 |

## 原生构建验证

推送客户端改动到 main 或在 GitHub Actions 手动运行 Native preview，可独立查看五项结果。macOS 构建通用应用并验证扫描包导入和界面。Android 运行单元测试、Lint 和预览包检查。iOS 会分别构建未签名 iPhone 应用和模拟器应用，随后在临时模拟器验证观影并保存截图。Windows 在 WinForms 内运行 WebView2 场景测试。HarmonyOS 在临时 Linux 环境使用 [命令行工具镜像](https://github.com/ErBWs/ohos-sdk/releases/tag/5.0.13.200) 的固定版本，逐个核对压缩分卷的 SHA-256 后构建手机和平板 HAP。此任务不读取本地开发者证书，不上传商店。

可从成功的工作流中下载各自的构建产物。Android 云端预览包由临时运行器的调试密钥签名，适合新模拟器。要保留手机现有数据并覆盖升级，请使用原签名的本机构建包。iPhone 设备版和 HarmonyOS 版都需要开发者签名后才能安装到对应的零售设备上。iOS 本地执行 `scripts/ios.sh device` 可以单独验证设备架构的编译。

### 两个鸿蒙构建目标

- DevEco 工程的目标是 HarmonyOS 手机与平板，应用版本取自 `AppScope/app.json5`，为 0.1.12。Hvigor 5.15 对模块包主版本要求从 1 开始，因此内部 entry 模块的包版本是 1.0.0。
- `scripts/openharmony.sh` 在临时目录用同一套 ArkTS 和页面，针对 OpenHarmony 的 default 和 tablet 设备配置执行 Hvigor Release 构建。这个额外的未签名 HAP 仅用于 OpenHarmony 开发验证。它不能作为零售版 HarmonyOS 手机的安装包。
- OpenHarmony 构建测试使用 macOS ARM64 版 5.0.3.135 公共 SDK、Node 22、JDK 17 和 Hvigor 5.15.5。环境变量 `OHOS_BASE_SDK_HOME` 指向包含 `15/ets`、`15/js`、`15/native`、`15/toolchains`、`15/previewer` 的完整 SDK 根目录，`HVIGOR_MODULES` 指向已安装 `@ohos/hvigor` 与 `@ohos/hvigor-ohos-plugin` 的 node_modules 目录。构建结果在 `build/oh/AllLink-unsigned.hap`，脚本会检查内置页面和字节码入口。

## 验证

- 安装 `pytest` 后运行 `python -m pytest -q tests`。测试使用临时目录与模拟上游，不会调用家庭设备。
- 运行 `npm install --no-save playwright` 和 `npx playwright install chromium webkit`，再分别运行 `node tests/ui.cjs` 和 `TEST_BROWSER=webkit node tests/ui.cjs`。额外设置 `TEST_HUB` 和 `TEST_TOKEN` 可以验证已启动的本地测试中枢。仅使用独立的回环地址模拟实例，测试会改动其数据。
- 在上述独立的模拟中枢设置 `TEST_HUB` 和 `TEST_TOKEN` 后，运行 `node tests/sharing.cjs` 验证 24 款预览、发布户型、邀请、权限、两端同步和撤销。运行 `node tests/space.cjs` 验证手势与扫描导入。两者都支持 `TEST_BROWSER=webkit`。
- `scripts/macos.sh --smoke` 用隔离的体验家庭测试 SwiftUI、设备操作、场景与房间，输出首页、平面截图。设置 `CHECK_METAL=1` 可额外验证 RealityKit 户型点选并保存 3D 渲染。仅对本机测试中枢设置 `TEST_HUB=http://127.0.0.1:端口` 和 `TEST_TOKEN`，会在 mock 模式执行观影和调灯。
- `scripts/ios-smoke.sh` 依赖 Xcode 和已安装的 iOS 16 或更高版本模拟器运行时。它会新建一台临时 iPhone 模拟器，安装应用，执行独立会话测试，成功时保存 `build/ios/smoke.png`，最后删除临时模拟器。没有安装到用户真机的步骤。
- Windows x64 上用 PowerShell 运行 `(Start-Process .\AllLink.exe -ArgumentList '--smoke-test' -Wait -PassThru).ExitCode`，文件名按发布包调整。该测试使用独立的临时 WebView2 目录，不读取用户的配对密钥。返回 0 表示通过，1 表示未能加载或超时，2 表示场景状态错误，3 表示脚本运行失败，4 表示无法启动 WebView2。
- `tests/native-scene.js` 用于 Windows 网页视图测试。它会验证 24 个设备、观影后的灯光亮度和窗帘位置、电视开关、客厅光影与本地事件记录。浏览器验证只覆盖共享页面和 JS 逻辑，各平台仍须单独验收。
- 生成各端产物后运行 `python3 scripts/verify.py`，核对内置页面、APK、HAP、Windows 单文件运行库、iOS 工程资源及 macOS 包。Apple 构建还会运行 `scripts/verify_apple.py` 检查包内资源、版本和动态链接。结构检查无法替代真机运行。
- 图标的 Lucide 许可见 `static/assets/icons.js`。
