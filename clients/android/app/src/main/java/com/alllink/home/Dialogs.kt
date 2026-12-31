package com.alllink.home

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.*
import androidx.compose.ui.window.*
import org.json.JSONArray
import org.json.JSONObject

@Composable
internal fun HomeDialogs(s: HomeState) {
    if (s.dialog.isNotEmpty()) {
        Dialog(
            onDismissRequest = { if (!s.busy) s.close() },
            properties =
                DialogProperties(
                    usePlatformDefaultWidth = false,
                    securePolicy =
                        if (s.dialog == "pair") SecureFlagPolicy.SecureOn
                        else SecureFlagPolicy.Inherit,
                ),
        ) {
            Box(
                Modifier.fillMaxSize().imePadding().clickable(enabled = !s.busy) { s.close() },
                contentAlignment = Alignment.BottomCenter,
            ) {
                Surface(
                    Modifier.widthIn(max = 560.dp)
                        .fillMaxWidth()
                        .heightIn(max = (LocalConfiguration.current.screenHeightDp * .89f).dp),
                    shape = RoundedCornerShape(topStart = 27.dp, topEnd = 27.dp),
                    color = panel,
                ) {
                    Column(
                        Modifier.verticalScroll(rememberScrollState()).padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        val d = s.home?.devices?.find { it.id == s.target }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                when (s.dialog) {
                                    "pair" -> "连接家庭中枢"
                                    "edit" -> if (s.target.isEmpty()) "新建场景" else "编辑场景"
                                    "pc" -> "电脑控制"
                                    "speaker" -> "音箱控制"
                                    else -> d?.name.orEmpty()
                                },
                                Modifier.weight(1f),
                                fontSize = 22.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                            SmallAction("x", "关闭面板") { if (!s.busy) s.close() }
                        }
                        when (s.dialog) {
                            "pair" -> PairDialog(s)
                            "edit" -> SceneEditor(s)
                            "device" -> if (d != null) DevicePanel(s, d)
                            "pc",
                            "speaker" -> MediaPanel(s)
                        }
                        if (s.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                    }
                }
            }
        }
    }
    if (s.confirmation.isNotEmpty())
        AlertDialog(
            onDismissRequest = { s.confirmation = "" },
            title = { Text("确认操作") },
            text = { Text(s.confirmation) },
            confirmButton = {
                Button(
                    {
                        val run = s.confirmAction
                        s.confirmation = ""
                        s.confirmAction = {}
                        run()
                    },
                    enabled = !s.busy,
                ) {
                    Text("确认执行")
                }
            },
            dismissButton = { TextButton({ s.confirmation = "" }) { Text("取消") } },
        )
}

@Composable
private fun PairDialog(s: HomeState) {
    var address by remember { mutableStateOf(s.hub?.base.orEmpty()) }
    var token by remember { mutableStateOf("") }
    var rememberMe by remember { mutableStateOf(false) }
    val context = androidx.compose.ui.platform.LocalContext.current
    val hubs = remember { mutableStateListOf<String>() }
    LaunchedEffect(Unit) {
        runCatching { discoverHubs(context).collect { if (it !in hubs) hubs.add(it) } }
    }
    Small("自动查找局域网中枢，也可粘贴一次性邀请链接。")
    for (base in hubs) TextButton({ address = base; token = "" }) { Text(base) }
    OutlinedTextField(
        address,
        { address = it; token = "" },
        label = { Text("中枢根地址") },
        placeholder = { Text("http://192.168.1.10:8000") },
        modifier = Modifier.fillMaxWidth(),
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
    )
    OutlinedTextField(
        token,
        { token = it },
        label = { Text("配对密钥") },
        modifier = Modifier.fillMaxWidth(),
        singleLine = true,
        visualTransformation = PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
    )
    Row(verticalAlignment = Alignment.CenterVertically) {
        Checkbox(rememberMe, { rememberMe = it })
        Text("在本机记住密钥")
    }
    Small("请优先使用 HTTPS。HTTP 会明文传输，只在可信局域网使用。仅在私人设备上保存配对信息。")
    Button({ s.pair(address, token, rememberMe) }, Modifier.fillMaxWidth(), enabled = !s.busy) {
        Text("连接并同步")
    }
    if (s.hub != null) TextButton({ s.disconnect() }) { Text("断开并返回体验家庭") }
}

@Composable
private fun CommandValue(d: Device, cmd: Command, change: (Command) -> Unit) {
    val range = d.range(cmd.op)
    if (range != null) {
        val value = (cmd.value as? Number)?.toDouble() ?: range.align(range.current)
        Row {
            Text(d.verb(cmd.op), Modifier.weight(1f))
            Text(value.display() + range.unit, color = accent, fontWeight = FontWeight.SemiBold)
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            TextButton(
                { change(cmd.copy(value = range.align(value - range.step))) },
                Modifier.width(45.dp),
                contentPadding = PaddingValues(0.dp),
            ) {
                Text("−", fontSize = 22.sp)
            }
            Slider(
                value.toFloat(),
                { change(cmd.copy(value = range.align(it.toDouble()))) },
                Modifier.weight(1f),
                valueRange = range.min.toFloat()..range.max.toFloat(),
            )
            TextButton(
                { change(cmd.copy(value = range.align(value + range.step))) },
                Modifier.width(45.dp),
                contentPadding = PaddingValues(0.dp),
            ) {
                Text("+", fontSize = 21.sp)
            }
        }
    } else if (cmd.op == "set_hvac_mode") {
        Text("运行模式")
        Row(
            Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            d.a.strings("hvac_modes").forEach { m ->
                Chip(modes[m] ?: m, cmd.value == m) { change(cmd.copy(value = m)) }
            }
        }
    }
}

private fun initial(d: Device, op: String): Command {
    val r = d.range(op)
    return Command(
        d.id,
        op,
        if (op == "set_hvac_mode")
            d.a.strings("hvac_modes").let { if (d.state in it) d.state else it.firstOrNull() }
        else r?.align(r.current),
    )
}

@Composable
private fun DevicePanel(s: HomeState, d: Device) {
    var room by remember(d.id) { mutableStateOf(d.room) }
    Small(d.label + "  ·  " + d.id)
    d.raw.optJSONObject("product")?.let { p ->
        com.alllink.home.space.DevicePreview(p)
        Text(p.getString("brand") + " · " + p.getString("model"))
        Small(p.getString("spec"))
        val mm = p.getJSONArray("mm")
        Small("宽 × 深 × 高  " + (0..2).joinToString(" × ") { mm.getString(it) } + " mm · 模拟")
    }
    if (d.a.has("current_temperature")) Small("当前室温 " + d.a.optString("current_temperature") + "°C")
    if (d.raw.has("last_updated")) Small("状态更新 " + d.raw.optString("last_updated"))
    if (s.home?.readOnly == true)
        Small("只读接入  " + d.raw.strings("supported").joinToString("、", transform = d::verb))
    if (s.writable && !d.broken) {
        Row(
            Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            d.ops
                .filterNot { it.startsWith("set_") }
                .forEach { op -> Chip(d.verb(op)) { s.send(Command(d.id, op)) } }
        }
        d.ops
            .filter { it.startsWith("set_") }
            .forEach { op ->
                var cmd by remember(d.id, op) { mutableStateOf(initial(d, op)) }
                CommandValue(d, cmd) { cmd = it }
                Button({ s.send(cmd) }, Modifier.fillMaxWidth(), enabled = !s.busy) {
                    Text("应用" + d.verb(op))
                }
                HorizontalDivider(color = soft)
            }
    }
    if (!s.owner) return
    OutlinedTextField(
        room,
        { room = it.take(24) },
        Modifier.fillMaxWidth(),
        label = { Text("所在房间") },
        singleLine = true,
    )
    FilledTonalButton({ s.assign(d.id, room) }, Modifier.fillMaxWidth(), enabled = !s.busy) {
        Text("保存房间")
    }
}

@Composable
private fun SceneEditor(s: HomeState) {
    val home = s.home ?: return
    val scene = home.scenes.firstOrNull { it.getString("id") == s.target }
    var name by remember { mutableStateOf(scene?.optString("name").orEmpty()) }
    var icon by remember { mutableStateOf(scene?.optString("icon") ?: "layers-3") }
    var time by remember { mutableStateOf(scene?.optString("time").orEmpty()) }
    val actions = remember {
        mutableStateMapOf<String, Command>().apply {
            scene?.list("actions")?.map(::Command)?.forEach { put(it.id, it) }
        }
    }
    OutlinedTextField(
        name,
        { name = it.take(32) },
        Modifier.fillMaxWidth(),
        label = { Text("场景名称") },
        singleLine = true,
    )
    Row(
        Modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        listOf(
                "layers-3",
                "house",
                "clapperboard",
                "moon",
                "door-open",
                "coffee",
                "sun",
                "sparkles",
            )
            .forEach { i ->
                IconButton(
                    { icon = i },
                    Modifier.background(if (icon == i) soft else panel, CircleShape),
                ) {
                    Glyph(i, 23, if (icon == i) accent else muted)
                }
            }
    }
    if (s.hub != null)
        OutlinedTextField(
            time,
            { time = it.take(5) },
            Modifier.fillMaxWidth(),
            label = { Text("每日时间 HH:mm，留空关闭") },
            singleLine = true,
        )
    Text("设备动作  ·  " + actions.size, fontWeight = FontWeight.SemiBold)
    home.devices
        .filter { it.ops.isNotEmpty() }
        .forEach { d ->
            key(d.id) {
                val cmd = actions[d.id]
                Row(
                    Modifier.fillMaxWidth().clickable {
                        if (cmd == null) actions[d.id] = initial(d, d.ops.first())
                        else actions.remove(d.id)
                    },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Checkbox(cmd != null, null, modifier = Modifier.padding(vertical = 8.dp))
                    Text("  " + d.name, Modifier.weight(1f))
                    Small(d.room)
                }
                if (cmd != null) {
                    Row(
                        Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        d.ops.forEach { op ->
                            Chip(d.verb(op), cmd.op == op) { actions[d.id] = initial(d, op) }
                        }
                    }
                    CommandValue(d, cmd) { actions[d.id] = it }
                }
            }
        }
    actions.keys
        .filter { id -> home.devices.none { it.id == id && it.ops.isNotEmpty() } }
        .forEach { id -> TextButton({ actions.remove(id) }) { Text("移除已失效的动作 · " + id) } }
    Button(
        {
            when {
                name.isBlank() || actions.size !in 1..32 -> s.notifyUser("请输入名称并选择 1 至 32 个设备动作")
                time.isNotEmpty() && !Regex("([01][0-9]|2[0-3]):[0-5][0-9]").matches(time) ->
                    s.notifyUser("请输入 24 小时时间，如 07:30")
                else ->
                    s.scene(
                        s.target,
                        JSONObject()
                            .put("name", name.trim())
                            .put("icon", icon)
                            .put("time", time)
                            .put("actions", JSONArray(actions.values.map { it.json() })),
                    )
            }
        },
        Modifier.fillMaxWidth(),
        enabled = !s.busy,
    ) {
        Text("保存场景")
    }
    if (scene != null)
        TextButton({ s.ask("删除「" + name + "」及其每日定时？") { s.scene(s.target, null) } }) {
            Text("删除场景")
        }
}

@Composable
private fun MediaPanel(s: HomeState) {
    val i = s.target.toInt()
    if (s.dialog == "pc") {
        val device = s.hubs[i]
        val name = device.optString("name")
        Text(name)
        val options =
            mapOf(
                "lock_screen" to "锁屏",
                "mute" to "静音",
                "unmute" to "取消静音",
                "shutdown_timer" to "30 分钟后关机",
                "cancel_shutdown" to "取消定时关机",
            )
        options.forEach { (op, label) ->
            FilledTonalButton(
                {
                    s.ask("确认控制真实电脑 " + name + " · " + label + "？") {
                        s.external(
                            "computers/command",
                            JSONObject()
                                .put("target_device", device.getString("device_id"))
                                .put("action", op)
                                .put("minutes", 30),
                        )
                    }
                },
                Modifier.fillMaxWidth(),
            ) {
                Text(label)
            }
        }
    } else {
        val name = s.speakers[i].getString("name")
        fun payload() = JSONObject().put("device_name", name)
        var level by remember { mutableFloatStateOf(30f) }
        var text by remember { mutableStateOf("") }
        Text(name)
        Button({ s.external("homepod/playback", payload().put("action", "toggle")) }) {
            Text("播放 / 暂停")
        }
        Slider(level, { level = it }, valueRange = 0f..100f)
        Button({ s.external("homepod/volume", payload().put("level", level.toInt())) }) {
            Text("应用音量 " + level.toInt() + "%")
        }
        OutlinedTextField(text, { text = it.take(500) }, label = { Text("播报文字") })
        Small("语音合成会将文字发送至 Edge TTS 服务。")
        Button(
            { s.external("homepod/tts", payload().put("text", text)) },
            enabled = text.isNotBlank(),
        ) {
            Text("语音播报")
        }
    }
}
