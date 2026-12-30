# AllLink 0.1.4 · 家庭中枢预览版

在一个仓库里维护五个平台的客户端、一个家庭中枢和一套中文界面。客户端使用各系统的 WebView 加载内置页面。首次打开就是可操作的体验家庭，离线演示无需安装 Python、配置大模型或提供厂商账号。

## 版本维护

每轮改动按补丁版本递增一次。打包前执行 `python3 scripts/version.py --bump`，同步各端版本、构建号和离线缓存，再运行 `python3 scripts/package.py`。用 `python3 scripts/version.py` 检查一致性。完成测试后提交并推送当前分支，构建产物留在仓库外。

## Liquid Glass 外观

首页使用随包提供的 AI 生成客厅图，灯光、窗帘、制冷和观影状态会影响画面明暗与色调。首页读取分配到「客厅」的温湿度传感器，温度也可取自空调的当前温度，没有可用读数时隐藏对应指标。在线设备数排除场景、不可用及状态未知的实体。

点击右上角的月亮或太阳即可切换主题，也可以在「设置 → 外观」中选择「跟随系统」。设备开关、房间选择和面板开合采用弹簧动画，系统开启减少动态效果后会直接切换。主题和材质偏好仅保存在本机。在「设置 → 外观 → 材质」切换默认的液态玻璃与可选的磨砂玻璃。

- Android 手机接入原生浮动导航，支持拖动选项。启用触摸探索或较大字体时使用带语义标签的网页导航。原生部分取自 liquid-glass-android 的 `c2c16d1`，源码与许可位于 `clients/android/app/src/main/java/dev/liquidglass/`。透明边缘允许点击穿透。
- Windows 版从 liquid-glass-windows 的 `0f3e481` 引入 `GlassSpring.cs`，由 C# 计算动画曲线并交给 WebView2 播放，许可在 `clients/windows/LiquidGlass-LICENSE`。保留现有 WinForms 容器。
- `static/assets/optics.js` 将 Android 的 `GlassShader.kt` 和 Windows 的 `GlassLens.hlsl` 中的液态光学计算移植到 WebGL。浮动导航采样浅色或深色背景，照片上的按钮采样客厅图对应位置，通过圆角距离场计算边缘折射、放大、色散和随指针移动的高光。正文和图标独立绘制。无 WebGL 时采用 Canvas 2D 分层采样，减少透明度模式下停用折射。
- Android 原生底栏随材质选择在 `LIQUID` 和 `FROSTED` 间切换。Android 13 及以上使用 AGSL 着色器，不支持时由原生库降级绘制。共享弹簧曲线位于 `static/assets/glass.js`，文件包含两套库随界面分发的 MIT 许可。

## 三分钟体验

1. 打开客户端或双击 `build/AllLink.html`。从 Git 获取源码时，请在项目根目录先运行 `python3 scripts/package.py`。
2. 首页的客厅、卧室和书房共有 10 台模拟设备。点一下「观影」试试，客厅主灯变为 15%，窗帘合拢，电视打开。再点「回家」还原日常照明。
3. 点设备名称调整参数或修改房间。场景页可新建、编辑或删除场景。管家支持「客厅主灯调到35%」「打开循环扇」「晚安」等单条指令，核对预览后再执行。动态保留最近 100 条操作。
4. 体验家庭保存在当前设备上。设置页可恢复初始状态。配对中枢后数据由中枢维护，断开连接会回到本机体验家庭。
5. 在 Mac 上双击 `手机预览.command` 或运行 `python3 scripts/preview.py --lan`，手机连同一个可信 Wi-Fi，浏览器打开终端显示的局域网地址。用完按 Control+C。此预览服务只提供界面和图标，不提供中枢 API。普通局域网 HTTP 预览需要服务保持运行。完整中枢页面在支持 Service Worker 的安全上下文中可缓存界面，设备状态和密钥不会放入该缓存。

## 启动家庭中枢

在项目根目录用 Python 3.12 运行，服务默认使用模拟家电。首次使用时可以按需将 `.env.example` 复制成 `.env`。已有配置请保留，并在启动前确认 `HA_MODE`。

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn core.main:app --host 127.0.0.1 --port 8000
```

浏览器打开 [本机中枢](http://127.0.0.1:8000/)，点击「体验家庭」输入配对密钥。未配置 `HUB_TOKEN` 时，第一次启动会把随机密钥写入服务器的 `.alllink/hub-token`。自定义时请使用随机的至少 16 位 ASCII 字符。请勿将密钥、真实配置或设备数据提交到仓库。

其他手机或电脑需要连接时，在可信局域网内将启动命令中的 127.0.0.1 改为 0.0.0.0，并在客户端使用运行中枢电脑的实际地址，例如 `http://192.168.1.10:8000`。HTTP、WS 为明文传输，请勿将端口映射到公网。所有配对端共享控制权限，开启「记住密钥」会保存在本地 WebView 或浏览器存储中。仅在私人设备上使用。断开连接会清除该端保存的密钥。

- 同一中枢上的客户端共用房间、场景与操作记录。首页每 20 秒轮询，也可点「刷新」。设备面板打开时会暂停轮询。
- 每日定时采用中枢所在时区，单进程每 10 秒检查一次。同一天同一场景最多自动执行一次。服务停机错过执行分钟后不补执行。请只启用一个 Uvicorn worker。场景逐项执行，失败会列出具体设备，已执行的动作不回滚。
- Linux 盒子可用 `docker compose up --build`。需要创建 `.env`。示例使用 host 网络和本地数据目录，确认防火墙与容器时区。Mac 上测试局域网音箱建议直接运行 Python。
- 原 HTTP 接口与 PC WebSocket 现在都需要请求头 `Authorization: Bearer <HUB_TOKEN>`。健康检查 `/api/health` 和界面公开。API 结构见 [本地接口文档](http://127.0.0.1:8000/docs)。

## 接入已有设备

1. 先在 Home Assistant 验证具体型号的控制能力，在中枢的 `.env` 设置 `HA_MODE=real`、`HA_URL` 和 `HA_TOKEN`，重启服务。客户端只需要 AllLink 的配对密钥。体验家庭的场景不会套用到真实家庭。
2. 当前会按实体能力提供灯、开关、空调、风扇、部分窗帘与已有场景，部分传感器与媒体播放器只读。首次接入可在设备详情里分配房间。控制结果「已下发」表示上游接受请求，实际状态以设备回报为准。没有直接实现各厂商账户登录、门锁控制或摄像头视频流。美的多联机、小爱音箱、HomePod 到米家等具体组合仍需逐一实测。
3. 设置页可通过已连接的中枢查找局域网音箱和已注册电脑。即使 `HA_MODE=mock`，这些连接也可能控制真实设备。HomePod 兼容性与授权取决于设备和网络，播报文本会发送至 Edge TTS。未授权时不要进行播报。
4. 管家默认在本机按名称匹配。配置 `LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL` 后可以主动选择交给模型。确认后会发送指令和设备信息给配置的服务，模型可直接调用家电、电脑和音箱工具。需要严格限制操作时请保留默认空密钥并关闭电脑代理。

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

共享界面在 `static/`，中枢在 `core/`，设备代理在 `agents/`。每次修改前端后，在仓库根目录运行 `python3 scripts/package.py`，生成独立 HTML，刷新 iOS、Android 与 HarmonyOS 工程的内置资源。源代码发布压缩包已经附带生成结果。

| 平台 | 工程和构建方式 |
| --- | --- |
| macOS 13+ | `clients/macos` 使用 AppKit 和 WKWebView。在 Mac 执行 `scripts/macos.sh` 生成 `build/macos/AllLink.app`，同时支持 Intel 与 Apple Silicon。使用本地临时签名，未经公证。 |
| Android 8+ | `clients/android` 使用 Java、Kotlin 和系统 WebView。JDK 17、Android SDK 34，在该目录执行 `./gradlew :app:assembleDebug`，产物在 `app/build/outputs/apk/debug/`。调试签名仅供试用。 |
| Windows x64 | `clients/windows` 使用 WinForms 和 WebView2。安装 .NET 10 SDK 后执行 `dotnet publish clients/windows -c Release -o build/windows`。EXE 包含 .NET 运行库，系统需要 Edge WebView2 Runtime。 |
| iOS 16+ | `clients/ios` 使用 UIKit 和 WKWebView。在安装 Xcode 和 iOS SDK 的 Mac 上打开 `AllLink.xcodeproj`，选择 AllLink 和模拟器运行。也可从仓库根目录执行 `scripts/ios.sh`。真机需配置开发团队、可用的 Bundle ID 和签名。 |
| HarmonyOS | `clients/harmonyos` 使用 ArkTS Stage 和 ArkWeb，目标 API 15，最低 API 12。用 DevEco Studio 打开该目录，安装匹配的 SDK，同步项目，选择签名配置后构建和调试。在已配置 DevEco 的 Mac 上设置 `DEVECO_SDK_HOME` 和 `HVIGORW` 后也可运行 `scripts/harmonyos.sh`。 |

## 原生构建验证

推送客户端改动到 main 或在 GitHub Actions 手动运行 Native preview，可独立查看三项结果。iOS 会分别构建未签名 iPhone 应用和模拟器应用，随后在临时模拟器验证观影并保存截图。Windows 在 WinForms 内运行 WebView2 场景测试。HarmonyOS 在临时 Linux 环境使用 [命令行工具镜像](https://github.com/ErBWs/ohos-sdk/releases/tag/5.0.13.200) 的固定版本，逐个核对压缩分卷的 SHA-256 后构建手机和平板 HAP。此任务不读取本地开发者证书，不上传商店。

可从成功的工作流中下载各自的构建产物。iPhone 设备版和 HarmonyOS 版都需要开发者签名后才能安装到对应的零售设备上。iOS 本地执行 `scripts/ios.sh device` 可以单独验证设备架构的编译。

### 两个鸿蒙构建目标

- DevEco 工程的目标是 HarmonyOS 手机与平板，应用版本取自 `AppScope/app.json5`，为 0.1.4。Hvigor 5.15 对模块包主版本要求从 1 开始，因此内部 entry 模块的包版本是 1.0.0。
- `scripts/openharmony.sh` 在临时目录用同一套 ArkTS 和页面，针对 OpenHarmony 的 default 和 tablet 设备配置执行 Hvigor Release 构建。这个额外的未签名 HAP 仅用于 OpenHarmony 开发验证。它不能作为零售版 HarmonyOS 手机的安装包。
- OpenHarmony 构建测试使用 macOS ARM64 版 5.0.3.135 公共 SDK、Node 22、JDK 17 和 Hvigor 5.15.5。环境变量 `OHOS_BASE_SDK_HOME` 指向包含 `15/ets`、`15/js`、`15/native`、`15/toolchains`、`15/previewer` 的完整 SDK 根目录，`HVIGOR_MODULES` 指向已安装 `@ohos/hvigor` 与 `@ohos/hvigor-ohos-plugin` 的 node_modules 目录。构建结果在 `build/oh/AllLink-unsigned.hap`，脚本会检查内置页面和字节码入口。

## 验证

- 安装 `pytest` 后运行 `python -m pytest -q tests`。测试使用临时目录与模拟上游，不会调用家庭设备。
- 运行 `npm install --no-save playwright` 和 `npx playwright install chromium webkit`，再分别运行 `node tests/ui.cjs` 和 `TEST_BROWSER=webkit node tests/ui.cjs`。额外设置 `TEST_HUB` 和 `TEST_TOKEN` 可以验证已启动的本地测试中枢。仅使用独立的回环地址模拟实例，测试会改动其数据。
- `scripts/macos.sh --smoke` 在临时 WKWebView 会话执行观影测试。可用同样的环境变量检查模拟中枢配对。
- `scripts/ios-smoke.sh` 依赖 Xcode 和已安装的 iOS 16 或更高版本模拟器运行时。它会新建一台临时 iPhone 模拟器，安装应用，执行独立会话测试，成功时保存 `build/ios/smoke.png`，最后删除临时模拟器。没有安装到用户真机的步骤。
- Windows x64 上用 PowerShell 运行 `(Start-Process .\AllLink.exe -ArgumentList '--smoke-test' -Wait -PassThru).ExitCode`，文件名按发布包调整。该测试使用独立的临时 WebView2 目录，不读取用户的配对密钥。返回 0 表示通过，1 表示未能加载或超时，2 表示场景状态错误，3 表示脚本运行失败，4 表示无法启动 WebView2。
- `tests/native-scene.js` 由 Windows、iOS 模拟器和 macOS 测试复用。它会验证 10 个设备、观影后的灯光亮度和窗帘位置、电视开关、客厅光影与本地事件记录。浏览器验证只覆盖共享页面和 JS 逻辑，各平台仍须单独验收。
- 生成各端产物后运行 `python3 scripts/verify.py`，核对内置页面、APK、HAP、Windows 单文件运行库、iOS 工程资源及 macOS 包。结构检查无法替代真机运行。
- 图标的 Lucide 许可见 `static/assets/icons.js`。
