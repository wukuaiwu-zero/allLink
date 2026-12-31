package com.alllink.home.space

import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.input.pointer.*
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import androidx.compose.ui.viewinterop.AndroidView
import com.alllink.home.*
import com.alllink.home.scan.*
import java.util.Locale
import kotlin.math.*

@Composable
internal fun PlanViewer(s: HomeState) {
    val orbit = s.mode == 2
    val plan = remember(s.plan, s.focus) { s.plan.focused(s.focus) }
    val room = plan.rooms.firstOrNull { it.id == s.focus }
    val initial = Pose.initial(orbit)
    var pose by remember(plan, orbit) { mutableStateOf(initial) }
    var tall by remember { mutableStateOf(false) }
    var size by remember { mutableStateOf(IntSize.Zero) }
    val density = LocalDensity.current.density
    fun zoom(by: Double) {
        pose = pose.copy(zoom = (pose.zoom * by).coerceIn(.46, 4.0))
    }
    val color = Color(0xff20393b)
    Column(
        Modifier.padding(horizontal = 12.dp)
            .fillMaxWidth()
            .clip(RoundedCornerShape(24.dp))
            .background(color)
    ) {
        Row(
            Modifier.padding(16.dp, 13.dp, 16.dp, 0.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    room?.name ?: if (plan.sample) "示例户型" else "我的户型",
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White,
                    fontSize = 19.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                val info =
                    if (room == null) plan.rooms.size.toString() + " 间"
                    else "层高 " + room.height.m() + " m"
                Text(
                    info + " · 约 " + String.format(Locale.CHINA, "%.1f m²", plan.area),
                    fontSize = 13.sp,
                    color = Color(0xffd2e7e5),
                )
            }
            if (room != null) {
                val n = s.home?.devices.orEmpty().count { it.room == room.name }
                if (n > 0)
                    Tool("设备 " + n) {
                        s.filter = room.name
                        s.selectMode(0)
                    }
                Tool("全屋") {
                    s.focus = ""
                    s.filter = ""
                }
            }
        }
        Box(
            Modifier.fillMaxWidth()
                .height(if (tall) 480.dp else 251.dp)
                .clip(RectangleShape)
                .onSizeChanged { size = it }
                .pointerInput(plan, orbit, size) {
                    detectTransformGestures { _, pan, scale, rotate ->
                        val two = scale != 1f || rotate != 0f
                        if (two || !orbit) {
                            val p = pose.pan + XZ(pan.x.toDouble(), pan.y.toDouble())
                            pose =
                                pose.copy(
                                    pan =
                                        XZ(
                                            p.x.coerceIn(-size.width * .65, size.width * .65),
                                            p.z.coerceIn(-size.height * .65, size.height * .65),
                                        )
                                )
                            zoom(scale.toDouble())
                        } else
                            pose =
                                pose.copy(
                                    yaw = pose.yaw - pan.x * .012 / density,
                                    pitch =
                                        (pose.pitch + pan.y * .009 / density).coerceIn(.29, 1.49),
                                )
                    }
                }
                .pointerInput(plan, size) {
                    detectTapGestures(
                        onDoubleTap = { pose = initial },
                        onTap = { at ->
                            if (room == null) {
                                val hit =
                                    Projection(plan, pose, size.width, size.height, density)
                                        .floor(XZ(at.x.toDouble(), at.y.toDouble()))
                                plan.rooms.find { it.contains(hit) }?.let { s.focus = it.id }
                            }
                        },
                    )
                }
        ) {
            if (size.width > 0 && size.height > 0) {
                val p =
                    remember(plan, pose, size, density) {
                        Projection(plan, pose, size.width, size.height, density)
                    }
                if (orbit)
                    AndroidView(
                        factory = { SceneView(it) },
                        modifier = Modifier.fillMaxSize(),
                        onReset = null,
                        onRelease = { it.release() },
                        update = { it.update(p) },
                    )
                else FloorCanvas(plan, p)
                if (room == null) {
                    val seen = mutableListOf<XZ>()
                    for (r in plan.rooms) {
                        val pos = p.project(r.label)
                        if (
                            seen.any {
                                abs(it.x - pos.x) < 60 * density && abs(it.z - pos.z) < 32 * density
                            }
                        )
                            continue
                        seen.add(pos)
                        Box(
                            Modifier.offset { IntOffset(pos.x.roundToInt(), pos.z.roundToInt()) }
                                .wrapContentSize(Alignment.TopStart, unbounded = true)
                                .graphicsLayer {
                                    translationX = -this.size.width / 2
                                    translationY = -this.size.height / 2
                                }
                                .widthIn(max = 96.dp)
                                .clip(CircleShape)
                                .background(Color(0xeffffbf2))
                                .clickable { s.focus = r.id }
                                .padding(10.dp, 5.dp)
                        ) {
                            Text(
                                r.name,
                                color = Color(0xff203336),
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 13.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().padding(13.dp, 0.dp, 11.dp, 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                if (orbit) "拖动旋转 · 双指缩放" else "拖动平移 · 双指缩放",
                Modifier.weight(1f),
                color = Color(0xffd2e7e5),
                fontSize = 12.sp,
            )
            Tool("−") { zoom(1 / 1.24) }
            Tool("+") { zoom(1.24) }
            Tool("复位") { pose = initial }
            Tool(if (tall) "收起" else "展开") { tall = !tall }
        }
    }
}

@Composable
private fun Tool(text: String, action: () -> Unit) {
    Box(
        Modifier.padding(start = 4.dp)
            .clip(CircleShape)
            .background(Color.White.copy(.12f))
            .clickable(onClick = action)
            .sizeIn(minWidth = 36.dp, minHeight = 38.dp)
            .padding(horizontal = 8.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, fontSize = if (text.length == 1) 20.sp else 13.sp, color = Color.White)
    }
}

@Composable
private fun FloorCanvas(plan: Plan, p: Projection) {
    Canvas(Modifier.fillMaxSize()) {
        fun screen(v: XZ) = p.project(v).let { Offset(it.x.toFloat(), it.z.toFloat()) }
        fun outline(points: List<XZ>) =
            Path().apply {
                for ((i, q) in points.withIndex()) {
                    val v = screen(q)
                    if (i == 0) moveTo(v.x, v.y) else lineTo(v.x, v.y)
                }
                close()
            }
        val colors = listOf(Color(0xfff7e7d1), Color(0xffdfede5), Color(0xffe1e8f1))
        plan.rooms.forEachIndexed { i, r ->
            drawPath(outline(r.points), colors[i % 3])
            for (o in r.items) {
                val shape =
                    outline(
                        listOf(XZ(-o.w, -o.d), XZ(o.w, -o.d), XZ(o.w, o.d), XZ(-o.w, o.d)).map {
                            o.center + (it * .5).rotated(o.angle)
                        }
                    )
                drawPath(shape, Color(0xfffffcf5))
                drawPath(shape, Color(0xffa3907b), style = Stroke((p.scale * .025).toFloat()))
            }
        }
        val thick = (p.scale * .12).toFloat()
        for (w in plan.edges) drawLine(
            Color(0xff5b5048),
            screen(w.a),
            screen(w.b),
            thick,
            StrokeCap.Square,
        )
        for ((w, win) in plan.cuts) drawLine(
            if (win) Color(0xff59afca) else Color(0xffd69053),
            screen(w.a),
            screen(w.b),
            thick * .74f,
        )
    }
}
