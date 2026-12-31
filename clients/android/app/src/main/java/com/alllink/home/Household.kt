package com.alllink.home

import java.time.OffsetDateTime
import com.alllink.home.space.Plan
import kotlin.math.*
import org.json.JSONArray
import org.json.JSONObject

internal fun JSONArray.rows() = List(length()) { getJSONObject(it) }

internal fun JSONObject.list(key: String) = optJSONArray(key)?.rows().orEmpty()

internal fun JSONObject.strings(key: String) =
    optJSONArray(key)?.let { a -> List(a.length()) { a.getString(it) } }.orEmpty()

internal fun Number.display() =
    if (toDouble() == toLong().toDouble()) toLong().toString() else toString()

internal val modes =
    linkedMapOf(
        "cool" to "制冷",
        "heat" to "制热",
        "dry" to "除湿",
        "auto" to "自动",
        "heat_cool" to "冷热自动",
        "fan_only" to "送风",
        "off" to "关闭",
    )
internal val verbs =
    mapOf(
        "turn_on" to "打开",
        "turn_off" to "关闭",
        "open_cover" to "拉开",
        "close_cover" to "合拢",
        "stop_cover" to "停止",
        "set_position" to "开合度",
        "set_hvac_mode" to "运行模式",
        "set_temperature" to "温度",
        "set_color_temp" to "色温",
        "set_brightness" to "亮度",
    )

internal data class Setting(
    val min: Double,
    val max: Double,
    val step: Double,
    val current: Double,
    val unit: String,
) {
    fun align(v: Double) =
        round(
            (min +
                round((v.coerceIn(min, max) - min) / step)
                    .coerceIn(0.0, floor((max - min) / step + 1e-6)) * step) * 10000
        ) / 10000
}

internal data class Command(val id: String, val op: String, val value: Any? = null) {
    constructor(
        json: JSONObject
    ) : this(
        json.getString("entity_id"),
        json.getString("action"),
        if (json.isNull("value")) null else json.opt("value"),
    )

    fun json(): JSONObject = JSONObject().put("entity_id", id).put("action", op).put("value", value)
}

internal class Device(val raw: JSONObject) {
    val id = raw.getString("entity_id")
    val name = raw.getString("name")
    val room = raw.optString("room").ifBlank { "未分配" }
    val domain = raw.getString("domain")
    val state = raw.getString("state")
    val a = raw.getJSONObject("attributes")
    val ops = raw.strings("capabilities").filter { it in verbs }
    val broken = domain != "scene" && state in listOf("unavailable", "unknown")
    val on = !broken && state !in listOf("off", "closed", "idle", "standby")
    val rack = a.optString("device_class") == "drying_rack"
    val toggle
        get() =
            (if (domain == "cover") {
                    if (on) "close_cover" else "open_cover"
                } else if (on && domain != "scene") "turn_off" else "turn_on")
                .takeIf { it in ops }

    val symbol =
        when (domain) {
            "light" -> "lightbulb"
            "climate" -> "air-vent"
            "fan" -> "fan"
            "sensor" -> "droplet"
            "binary_sensor" -> "person-standing"
            "cover" -> "blinds"
            "scene" -> "layers-3"
            "media_player" -> "speaker"
            "lock" -> "lock-keyhole"
            else -> if (id == "switch.tv") "tv" else "plug-zap"
        }
    val label
        get() =
            when {
                broken -> "离线"
                domain == "sensor" -> state + a.optString("unit_of_measurement")
                domain == "binary_sensor" -> when (a.optString("device_class")) {
                    "moisture" -> if (on) "检测到水" else "干燥"
                    "connectivity" -> if (on) "已联网" else "未联网"
                    "door", "window", "opening" -> if (on) "已打开" else "已关闭"
                    else -> if (on) "有人" else "无人"
                }
                domain == "lock" -> when(state) { "locked" -> "已上锁"; "unlocked" -> "未上锁"; else -> state }
                domain == "vacuum" -> if (state == "docked") "充电座待机" else state
                domain == "camera" -> "待机"
                domain == "media_player" -> if (state == "playing") "播放中" else state
                domain == "scene" -> "执行场景"
                domain == "cover" && a.has("current_position") ->
                    (if (rack) "位置 " else "开合 ") + a.optInt("current_position") + "%"
                !on -> "已关闭"
                domain == "light" && a.has("brightness") -> "亮度 " + a.optInt("brightness") + "%"
                domain == "climate" ->
                    (modes[state] ?: "开启") +
                        (if (a.has("temperature")) " " + a.optString("temperature") + "°" else "")
                else -> "已开启"
            }

    fun verb(op: String) =
        when {
            domain == "scene" -> "执行场景"
            rack && op == "open_cover" -> "上升"
            rack && op == "close_cover" -> "下降"
            else -> verbs[op] ?: op
        }

    fun range(op: String): Setting? {
        val r =
            when (op) {
                "set_position" ->
                    Setting(0.0, 100.0, 1.0, a.optDouble("current_position", 50.0), "%")
                "set_brightness" -> Setting(0.0, 100.0, 1.0, a.optDouble("brightness", 80.0), "%")
                "set_temperature" ->
                    Setting(
                        a.optDouble("min_temp", 16.0),
                        a.optDouble("max_temp", 30.0),
                        a.optDouble("target_temp_step", 1.0),
                        a.optDouble("temperature", 25.0),
                        "°C",
                    )
                "set_color_temp" ->
                    Setting(
                        a.optDouble("min_color_temp_kelvin", 2000.0),
                        a.optDouble("max_color_temp_kelvin", 6500.0),
                        1.0,
                        a.optDouble("color_temp_kelvin", 4000.0),
                        " K",
                    )
                else -> return null
            }
        return r.takeIf { it.min < it.max && it.step > 0 && it.current.isFinite() }
    }

    fun validate(cmd: Command) {
        require(!broken && cmd.id == id && cmd.op in ops) { "设备不可用或不支持此操作" }
        val r = range(cmd.op)
        when {
            cmd.op == "set_hvac_mode" -> require(cmd.value in a.strings("hvac_modes")) { "不支持该模式" }
            r != null ->
                require(
                    cmd.value is Number && cmd.value.toDouble() == r.align(cmd.value.toDouble())
                ) {
                    "范围 " +
                        r.min.display() +
                        "–" +
                        r.max.display() +
                        r.unit +
                        "，步长 " +
                        r.step.display()
                }
            else -> require(!cmd.op.startsWith("set_") && cmd.value == null) { "请检查设备参数" }
        }
    }

    fun describe(cmd: Command): String {
        val v = cmd.value
        val extra =
            when (v) {
                is Number -> " " + v.display() + range(cmd.op)?.unit.orEmpty()
                is String -> " " + (modes[v] ?: v)
                else -> ""
            }
        return name + " · " + verb(cmd.op) + extra
    }

    fun demo(cmd: Command) {
        validate(cmd)
        fun change(value: String) {
            raw.put("state", value)
        }
        val v = (cmd.value as? Number)?.toDouble()
        when (cmd.op) {
            "turn_on" -> {
                change(a.optString("hvac_mode", "on").takeIf { it != "off" } ?: "cool")
                if (a.optInt("brightness", -1) == 0) a.put("brightness", 80)
            }
            "turn_off" -> change("off")
            "open_cover",
            "close_cover",
            "set_position" -> {
                val pos = v ?: if (cmd.op == "open_cover") 100.0 else 0.0
                a.put("current_position", pos)
                change(if (pos > 0) "open" else "closed")
            }
            "set_temperature" -> a.put("temperature", v)
            "set_hvac_mode" -> {
                change(cmd.value.toString())
                if (cmd.value != "off") a.put("hvac_mode", cmd.value)
            }
            "set_brightness" -> {
                a.put("brightness", v)
                change(if (v!! > 0) "on" else "off")
            }
            "set_color_temp" -> {
                a.put("color_temp_kelvin", v)
                change("on")
            }
        }
    }
}

internal class Household(val raw: JSONObject) {
    val devices = raw.getJSONArray("devices").rows().map(::Device)
    val scenes = raw.getJSONArray("scenes").rows()
    val events = raw.getJSONArray("events").rows()
    val readOnly = raw.optBoolean("read_only")
    val real = raw.getString("mode") == "real"
    val shared by lazy {
        raw.optJSONObject("layout")?.let { layout ->
            runCatching { Plan.from(layout.getJSONObject("survey"),layout.list("bindings")) }.getOrNull()
        }
    }

    init {
        require(raw.getString("mode") in listOf("mock", "real")) { "中枢版本不兼容" }
    }

    fun device(id: String) = devices.firstOrNull { it.id == id } ?: error("未找到设备")

    fun changed(message: String, update: (Household) -> Unit): Household {
        val copy = Household(JSONObject(raw.toString()))
        update(copy)
        val event =
            JSONObject().put("at", OffsetDateTime.now()).put("message", message).put("ok", true)
        copy.raw.put("events", JSONArray(listOf(event) + events.take(99)))
        return Household(copy.raw)
    }

    fun parse(text: String): Command {
        val q = text.replace(Regex("\\s+"), "").replace(Regex("^(请|帮我)"), "")
        val d =
            devices.filter { q.contains(it.name) && it.ops.isNotEmpty() }.singleOrNull()
                ?: error("请使用完整设备名下达一条指令，或输入场景名")
        val word = q.replaceFirst(d.name, "")
        val mode =
            modes.entries.firstOrNull {
                word == it.value || word == "调到" + it.value || word == "切换到" + it.value
            }
        val number =
            Regex("^(?:亮度|温度|开合|色温)?(?:设为|调到|调至|设置为)?(-?\\d+(?:\\.\\d+)?)(?:%|度|℃|K)?$")
                .matchEntire(word)
        val op =
            when {
                word in listOf("开启", "打开", "开") ->
                    if (d.domain == "cover") "open_cover" else "turn_on"
                word in listOf("关闭", "关掉", "关") ->
                    if (d.domain == "cover") "close_cover" else "turn_off"
                word in listOf("上升", "拉开") -> "open_cover"
                word in listOf("下降", "合拢") -> "close_cover"
                word == "停止" -> "stop_cover"
                mode != null -> "set_hvac_mode"
                number == null -> error("无法识别，请只输入一个操作")
                d.domain == "light" ->
                    if ("色温" in word || "K" in word) "set_color_temp" else "set_brightness"
                d.domain == "cover" -> "set_position"
                else -> "set_temperature"
            }
        return Command(
                d.id,
                op,
                if (op == "set_hvac_mode") mode?.key else number?.groupValues?.get(1)?.toDouble(),
            )
            .also(d::validate)
    }
}
