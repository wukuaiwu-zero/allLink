package com.alllink.home

import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

@Composable
internal fun ScenesPage(s: HomeState) {
    val h = s.home
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (h == null) {
            Offline(s)
            return@Column
        }
        if (!s.owner) {
            Small("家庭场景仅供管理员使用")
            return@Column
        }
        Small(
            if (s.hub == null) "体验家庭可手动执行，连接中枢后支持每日定时。"
            else "每日定时按中枢时区执行 · " + h.raw.optString("timezone")
        )
        if (s.writable)
            Button({ s.show("edit") }) {
                Glyph("plus", 18)
                Text(" 新建场景")
            }
        for (scene in h.scenes) Panel {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Glyph(scene.optString("icon"), 25, accent)
                Text(
                    scene.optString("name"),
                    Modifier.weight(1f),
                    fontSize = 18.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                if (s.writable) {
                    SmallAction("pencil", "编辑" + scene.optString("name")) {
                        s.show("edit", scene.getString("id"))
                    }
                    FilledTonalButton({ s.runScene(scene) }, enabled = !s.busy) { Text("执行") }
                }
            }
            if (scene.optString("time").isNotEmpty()) Small("每天 " + scene.optString("time"))
            for (item in scene.list("actions")) {
                val cmd = Command(item)
                Small(h.devices.find { it.id == cmd.id }?.describe(cmd) ?: cmd.id + " · 设备已移除")
            }
        }
    }
}

@Composable
internal fun AssistantPage(s: HomeState, scroll: ScrollState) {
    var input by remember { mutableStateOf("") }
    var server by remember { mutableStateOf(false) }
    val speech =
        rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result
            ->
            result.data
                ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                ?.firstOrNull()
                ?.let { input = it }
        }
    LaunchedEffect(s.messages.size) { scroll.animateScrollTo(scroll.maxValue) }
    Column(
        Modifier.padding(horizontal = 18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (s.home == null) {
            Offline(s)
            return@Column
        }
        Panel {
            Glyph("sparkles", 33, accent)
            Text("想让家里做点什么？", fontSize = 21.sp, fontWeight = FontWeight.SemiBold)
            Small("说出设备名称和一个动作，核对后再执行。")
            val prompts =
                s.home!!.scenes.take(2).map { it.optString("name") } +
                    s.home!!
                        .devices
                        .filter { "set_brightness" in it.ops }
                        .take(1)
                        .map { it.name + "调到35%" }
            Row(
                Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                prompts.forEach { q -> Chip(q) { input = q } }
            }
        }
        for (text in s.messages) Panel { Text(text) }
        if (s.home!!.raw.optBoolean("llm"))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(server, { server = it })
                Text("使用中枢模型")
            }
        OutlinedTextField(
            input,
            { input = it.take(1000) },
            Modifier.fillMaxWidth(),
            label = { Text("输入一条指令") },
            minLines = 2,
            shape = RoundedCornerShape(18.dp),
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            SmallAction("mic", "语音输入") {
                runCatching {
                        speech.launch(
                            Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                                .putExtra(
                                    RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM,
                                )
                                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "zh-CN")
                        )
                    }
                    .onFailure { s.notifyUser("当前系统未提供语音输入，请使用输入法") }
            }
            Button(
                {
                    s.prompt(input, server)
                    input = ""
                },
                enabled = input.isNotBlank() && !s.busy,
            ) {
                Text("预览指令  ")
                Glyph("send", 17)
            }
        }
    }
}

@Composable
internal fun ActivityPage(s: HomeState) {
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 18.dp),
        verticalArrangement = Arrangement.spacedBy(9.dp),
    ) {
        val h = s.home
        if (h == null) {
            Offline(s)
            return@Column
        }
        if (h.events.isEmpty())
            Panel {
                Text("暂无动态")
                Small("操作设备或执行场景后，这里会显示最近 100 条记录。")
            }
        for (event in h.events) Panel {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Glyph(
                    if (event.optBoolean("ok", true)) "circle-check" else "circle-alert",
                    22,
                    accent,
                )
                Column {
                    Text(event.optString("message"), fontWeight = FontWeight.Medium)
                    val date = event.optString("at")
                    Small(
                        runCatching {
                                OffsetDateTime.parse(date)
                                    .format(DateTimeFormatter.ofPattern("MM月dd日  HH:mm:ss"))
                            }
                            .getOrDefault(date)
                    )
                }
            }
        }
    }
}

@Composable
private fun AccessRow(label: String, value: String, click: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clickable(onClick = click).padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, Modifier.weight(1f))
        Small(value)
        Glyph("chevron-right", 17, muted)
    }
}

@Composable
internal fun SettingsPage(s: HomeState) {
    val scan = LocalScan.current
    Column(Modifier.fillMaxWidth().padding(horizontal = 18.dp)) {
        Panel {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Glyph("router", 25, accent)
                Text("  " + s.title, fontWeight = FontWeight.SemiBold, fontSize = 18.sp)
            }
            Small(s.hub?.base ?: "体验家庭只保存在本机，不会控制真实家电。")
            if (s.error.isNotEmpty()) Small(s.error)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Chip(if (s.hub == null) "连接中枢" else "重新配对", true) { s.show("pair") }
                if (s.hub != null) Chip("断开连接") { s.disconnect() }
            }
        }
        val home = s.home
        if (home?.real == true) {
            Section("Home Assistant", "重新读取") { s.refresh() }
            Panel {
                Small(
                    s.title +
                        " · 已识别 " +
                        home.devices.size +
                        " 台 · 离线 " +
                        home.devices.count { it.broken } +
                        " 台"
                )
                home.raw.strings("missing").forEach { Small("未找到 " + it) }
                home.devices.forEach { d -> AccessRow(d.name, d.label) { s.show("device", d.id) } }
            }
        }
        Section("家庭空间")
        Panel {
            AccessRow("扫描我的家", "扫描与导出", scan)
            Small("使用相机标记墙角、门窗和家具，保存后可在首页查看立体户型。")
        }
        if (home?.shared != null) {
            Panel {
                Small(if (s.preferLocal) "本机户型" else "共享户型 · 随家庭中枢更新")
                Chip(if (s.preferLocal) "查看共享户型" else "查看本机户型") {
                    s.preferLocal = !s.preferLocal
                    s.focus = ""
                }
            }
        }
        if (s.hub != null && s.available && s.owner) {
            if (!s.localPlan.sample) Chip("共享本机户型") { s.publish() }
            Section("音箱和电脑", "查找设备") { s.discover() }
            Panel {
                Small("这些操作会控制真实设备，即使家电处于模拟模式。")
                s.hubs.forEachIndexed { i, device ->
                    AccessRow(device.optString("name"), device.optString("os_type")) {
                        s.show("pc", i.toString())
                    }
                }
                s.speakers.forEachIndexed { i, p ->
                    AccessRow(p.optString("name"), p.optString("model")) {
                        s.show("speaker", i.toString())
                    }
                }
            }
        }
        Section("外观")
        Panel {
            Text("主题")
            Choices(listOf("跟随系统", "浅色", "深色"), s.theme) {
                s.theme = it
                s.saveStyle()
            }
            HorizontalDivider(color = soft)
            Text("底栏材质")
            Choices(listOf("液态玻璃", "磨砂玻璃"), if (s.liquid) "液态玻璃" else "磨砂玻璃") {
                s.liquid = it == "液态玻璃"
                s.saveStyle()
            }
        }
        Section("关于 AllLink")
        Panel {
            Text("AllLink  v" + BuildConfig.VERSION_NAME + "  ·  Android")
            Small("扫描项目保存在本机。连接中枢后，设备状态和可用操作以中枢为准。")
            if (s.hub == null)
                TextButton({ s.ask("恢复初始体验家庭？设备状态、场景和动态将重置，扫描项目保留。") { s.reset() } }) {
                    Text("恢复初始体验家庭")
                }
        }
    }
}
