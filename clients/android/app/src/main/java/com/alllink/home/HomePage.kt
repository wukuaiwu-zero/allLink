package com.alllink.home

import android.app.ActivityManager
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import com.alllink.home.space.PlanViewer
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
internal fun HomePage(s: HomeState) {
    val scan = LocalScan.current
    val devices = s.home?.devices.orEmpty()
    val h = s.home
    if (s.mode == 0) Photo(s, devices)
    else {
        Top(s, false)
        PlanViewer(s)
    }
    Column(Modifier.padding(horizontal = 18.dp)) {
        Row(
            Modifier.fillMaxWidth().padding(top = 13.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val supports =
                LocalContext.current
                    .getSystemService(ActivityManager::class.java)
                    .deviceConfigurationInfo
                    .reqGlEsVersion >= 0x30000
            Row(Modifier.weight(1f).background(soft, CircleShape).padding(4.dp)) {
                listOf("实景", "2D 平面", "3D 户型").forEachIndexed { index, v ->
                    val active = s.mode == index
                    Box(
                        Modifier.weight(1f)
                            .heightIn(min = 36.dp)
                            .clip(CircleShape)
                            .background(if (active) panel else Color.Transparent)
                            .clickable {
                                if (index == 2 && !supports) {
                                    s.notifyUser("设备不支持 3D，已切换平面图")
                                    s.selectMode(1)
                                } else s.selectMode(index)
                            }
                            .semantics { selected = active },
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            v,
                            color = if (active) ink else muted,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                            fontSize = 13.sp,
                        )
                    }
                }
            }
            Spacer(Modifier.width(10.dp))
            Row(
                Modifier.clip(CircleShape)
                    .background(panel)
                    .clickable(onClick = scan)
                    .padding(12.dp, 11.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Glyph("scan-line", 18, accent)
                Text(" 扫描", color = accent, fontSize = 14.sp)
            }
        }
        if (s.mode != 0) {
            Row(
                Modifier.padding(top = 10.dp).horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Chip("全屋", s.focus.isEmpty()) {
                    s.focus = ""
                    s.filter = ""
                }
                s.plan.rooms.forEach { r -> Chip(r.name, s.focus == r.id) { s.focus = r.id } }
            }
        }
        if (h == null) {
            Offline(s)
            return@Column
        }
        if (s.owner) Section("快捷场景", "管理场景  ›") { s.page = 1 }
        if (h.scenes.isEmpty()) { if (s.owner) Chip("创建第一个场景") { s.show("edit") } }
        else
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                val scenes = h.scenes.take(4)
                scenes.forEachIndexed { i, scene ->
                    val chosen = s.active == scene.getString("id")
                    val color =
                        listOf(
                            Color(0xffca7d28),
                            Color(0xff2c8b7a),
                            Color(0xff8074bd),
                            Color(0xffc66e51),
                        )[i]
                    Column(
                        Modifier.weight(1f)
                            .clip(RoundedCornerShape(18.dp))
                            .background(if (chosen) color else panel)
                            .clickable(enabled = s.writable && !s.busy) { s.runScene(scene) }
                            .padding(4.dp, 9.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Glyph(
                            scene.optString("icon", "layers-3"),
                            26,
                            if (chosen) Color.White else color,
                        )
                        Text(
                            scene.getString("name"),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Medium,
                            color = if (chosen) Color.White else ink,
                        )
                    }
                }
            }
        val list = devices.filter { s.filter.isBlank() || it.room == s.filter }
        Section("我的设备  " + list.size, "刷新") { s.refresh() }
        Row(
            Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(19.dp),
        ) {
            (listOf("") + devices.map { it.room }.distinct()).forEach { room ->
                val chosen = room == s.filter
                Column(
                    Modifier.clickable { s.filter = room }.padding(horizontal = 2.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        room.ifEmpty { "全部" },
                        color = if (chosen) ink else muted,
                        fontSize = 15.sp,
                        fontWeight = if (chosen) FontWeight.SemiBold else FontWeight.Normal,
                    )
                    Box(
                        Modifier.padding(top = 6.dp)
                            .size(21.dp, 3.dp)
                            .background(if (chosen) accent else Color.Transparent, CircleShape)
                    )
                }
            }
        }
        if (list.isEmpty()) Small("暂无设备，请检查中枢配置")
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val columns = if (maxWidth > 650.dp) 4 else if (maxWidth > 480.dp) 3 else 2
            Column {
                list.chunked(columns).forEach { group ->
                    Row(
                        Modifier.fillMaxWidth().padding(top = 10.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        group.forEach { d -> key(d.id) { DeviceCard(s, d, Modifier.weight(1f)) } }
                        repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
            }
        }
    }
}

@Composable
internal fun Offline(s: HomeState) {
    Spacer(Modifier.height(14.dp))
    Panel {
        Text(s.error.ifEmpty { "正在连接中枢…" })
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Chip("重试") { s.refresh() }
            Chip("连接设置") { s.show("pair") }
        }
    }
}

@Composable
private fun Top(s: HomeState, overlay: Boolean) {
    val color = if (overlay) Color.White else ink
    Row(
        Modifier.fillMaxWidth().padding(18.dp, 11.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(9.dp),
    ) {
        Row(
            Modifier.weight(1f).clickable { s.show("pair") }.heightIn(min = 41.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Glyph("house", 19, color)
            Text(s.title, color = color, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
            Glyph("chevron-down", 15, color)
        }
        SmallAction("sparkles", "问问管家", overlay) { s.page = 2 }
        val dark = MaterialTheme.colorScheme.background.luminance() < .5f
        SmallAction(if (dark) "sun" else "moon", "切换主题", overlay) {
            s.theme = if (dark) "浅色" else "深色"
            s.saveStyle()
        }
    }
}

@Composable
private fun Photo(s: HomeState, devices: List<Device>) {
    val living = devices.filter { it.room == "客厅" && !it.broken }
    val ac = living.firstOrNull { it.domain == "climate" }
    val lamp = living.firstOrNull { it.domain == "light" }
    val curtain = living.firstOrNull { it.domain == "cover" && !it.rack }
    val movie = living.any { (it.id == "switch.tv" || it.domain == "media_player") && it.on }
    val level = if (lamp?.on == true) lamp.a.optInt("brightness", 100) / 100f else 0f
    val shade = 1 - (curtain?.a?.optInt("current_position", 100) ?: 100) / 100f
    val dim by
        animateFloatAsState(
            (shade * (1 - level * .46f) * .52f + if (movie) .17f else 0f).coerceIn(0f, .8f),
            label = "窗帘",
        )
    val now = LocalDateTime.now()
    Box(
        Modifier.fillMaxWidth()
            .heightIn(min = 244.dp)
            .clip(RoundedCornerShape(bottomStart = 27.dp, bottomEnd = 27.dp))
    ) {
        Image(
            LocalPhoto.current,
            null,
            Modifier.matchParentSize(),
            contentScale = ContentScale.Crop,
        )
        Box(
            Modifier.matchParentSize()
                .background(
                    Brush.horizontalGradient(listOf(Color.Black.copy(.53f), Color.Black.copy(.08f)))
                )
                .background(
                    Brush.verticalGradient(
                        listOf(Color(0xff30251c), Color.Transparent, Color.Black.copy(.32f))
                    )
                )
                .background(Color(0xff091533).copy(dim))
                .background(Color(0xfff9b430).copy(level * .085f))
        )
        if (ac?.state == "cool")
            Box(
                Modifier.matchParentSize()
                    .background(
                        Brush.horizontalGradient(listOf(Color.Transparent, Color(0x1755baff)))
                    )
            )
        Column {
            Top(s, true)
            Column(Modifier.padding(23.dp, 8.dp, 18.dp, 16.dp)) {
                Text(
                    now.format(DateTimeFormatter.ofPattern("M月d日  ·  EEEE", Locale.CHINA)),
                    fontSize = 13.sp,
                    color = Color.White.copy(.88f),
                )
                Text(
                    when (now.hour) {
                        in 5..11 -> "早上好"
                        in 12..17 -> "下午好"
                        else -> "晚上好"
                    },
                    fontSize = 34.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White,
                )
                Spacer(Modifier.height(17.dp))
                fun read(kind: String) =
                    living
                        .firstOrNull {
                            it.domain == "sensor" && it.a.optString("device_class") == kind
                        }
                        ?.state
                val temp = read("temperature") ?: ac?.a?.opt("current_temperature")?.toString()
                val humidity = read("humidity")
                Row(
                    Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(28.dp),
                ) {
                    if (temp != null) Stat(temp + "°C", "客厅温度", "thermometer")
                    if (humidity != null) Stat(humidity + "%", "相对湿度", "droplet")
                    if (s.available)
                        Stat(
                            devices.count { !it.broken && it.domain != "scene" }.toString() + " 台",
                            "在线设备",
                            "radio",
                        )
                }
            }
        }
    }
}

@Composable
private fun Stat(value: String, title: String, key: String) {
    Column {
        Text(
            value,
            fontSize = 22.sp,
            lineHeight = 30.sp,
            color = Color.White,
            fontWeight = FontWeight.Medium,
        )
        Row(verticalAlignment = Alignment.CenterVertically) {
            Glyph(key, 13, Color.White)
            Text(" " + title, fontSize = 12.sp, color = Color.White.copy(.9f))
        }
    }
}

@Composable
private fun DeviceCard(s: HomeState, d: Device, modifier: Modifier) {
    val color =
        when (d.domain) {
            "light" -> Color(0xffd88823)
            "climate",
            "sensor" -> Color(0xff428cb7)
            "cover" -> Color(0xff8b70c7)
            else -> Color(0xff278878)
        }
    val surface by animateColorAsState(if (d.on) panel else panel.copy(.64f), label = "开关")
    Column(
        modifier
            .clip(RoundedCornerShape(21.dp))
            .background(surface)
            .clickable { s.show("device", d.id) }
            .padding(14.dp, 11.dp)
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(39.dp).background(color.copy(if (d.on) .15f else .06f), CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Glyph(d.symbol, 24, if (d.on) color else muted)
            }
            Spacer(Modifier.weight(1f))
            val toggle = d.toggle
            if (toggle != null && s.writable && !d.broken && d.domain != "scene") {
                val track by animateColorAsState(if (d.on) ink else muted.copy(.27f), label = "轨道")
                Box(
                    Modifier.size(48.dp, 44.dp)
                        .clickable(enabled = !s.busy, role = Role.Switch) {
                            s.send(Command(d.id, toggle))
                        }
                        .semantics {
                            contentDescription = d.name + " · " + d.verb(toggle)
                            stateDescription = d.label
                        },
                    contentAlignment = Alignment.CenterEnd,
                ) {
                    Box(Modifier.size(42.dp, 24.dp).background(track, CircleShape).padding(3.dp)) {
                        val offset by
                            androidx.compose.animation.core.animateDpAsState(
                                if (d.on) 18.dp else 0.dp,
                                label = "按钮",
                            )
                        Box(Modifier.offset(x = offset).size(18.dp).background(panel, CircleShape))
                    }
                }
            } else Glyph("chevron-right", 18, muted)
        }
        Spacer(Modifier.height(8.dp))
        Text(
            d.name,
            fontSize = 16.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            d.room + " · " + d.label,
            color = muted,
            fontSize = 13.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}
