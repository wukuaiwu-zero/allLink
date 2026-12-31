package com.alllink.home.space

import com.alllink.home.list
import com.alllink.home.scan.*
import kotlin.math.*
import org.json.JSONObject

internal data class Furnishing(
    val id: String,
    val kind: String,
    val center: XZ,
    val w: Double,
    val d: Double,
    val h: Double,
    val angle: Double = 0.0,
    val base: Double = 0.0,
)

internal data class Cut(val wall: Wall, val window: Boolean)

internal class Room(
    val id: String,
    val name: String,
    val points: List<XZ>,
    val height: Double,
    val cuts: List<Cut>,
    val items: List<Furnishing>,
) {
    val walls = points.mapIndexed { i, p -> Wall(p, points[(i + 1) % points.size]) }
    val area = abs(walls.sumOf { it.a.cross(it.b) }) / 2

    fun contains(p: XZ): Boolean =
        walls.count { w ->
            (w.a.z > p.z) != (w.b.z > p.z) && p.x < w.a.x + (p.z - w.a.z) * w.edge.x / w.edge.z
        } % 2 == 1

    val triangles by lazy { triangulate(points) }
    val label by lazy {
        val c = points.reduce(XZ::plus) * (1.0 / points.size)
        if (contains(c)) c
        else triangles.maxBy { (it[1] - it[0]).cross(it[2] - it[0]) }.reduce(XZ::plus) * (1.0 / 3)
    }
}

internal data class Placement(val id: String, val model: String, val point: XZ, val base: Double, val yaw: Double) {
    // A cutaway view has low walls. Keep the physical mounting height in the survey.
    val displayBase get() = when (model) {
        "ac", "curtain", "radar", "camera", "panel", "meter", "contact", "lock" -> min(base, .76)
        else -> base
    }
}

internal class Plan(val id: String, val rooms: List<Room>, val sample: Boolean = false,
    val survey: JSONObject? = null, val placements: List<Placement> = emptyList(),
    val previewSpan: Double? = null) {
    val area = rooms.sumOf { it.area }
    val corners = rooms.flatMap { it.points }
    val center =
        XZ(
            (corners.minOf { it.x } + corners.maxOf { it.x }) / 2,
            (corners.minOf { it.z } + corners.maxOf { it.z }) / 2,
        )
    val cuts =
        rooms
            .flatMap { it.cuts }
            .fold(mutableListOf<Cut>()) { acc, cut ->
                if (
                    acc.none {
                        ((it.wall.a + it.wall.b) - (cut.wall.a + cut.wall.b)).length < .04 &&
                            abs(it.wall.width - cut.wall.width) < .04
                    }
                )
                    acc.add(cut)
                acc
            }
    // Cut both faces of a doorway, including unequal-length shared walls.
    val edges =
        rooms.flatMap { room ->
            room.walls.flatMap { w ->
                val spans =
                    cuts
                        .mapNotNull { cut ->
                            val d = cut.wall
                            val gap = abs((d.point(d.width * .5) - w.a).cross(w.tangent))
                            if (gap > .12 || abs(d.tangent.cross(w.tangent)) > .08) null
                            else {
                                val a = (d.a - w.a).dot(w.tangent)
                                val b = (d.b - w.a).dot(w.tangent)
                                val lo = min(a, b).coerceAtLeast(0.0)
                                val hi = max(a, b).coerceAtMost(w.width)
                                if (hi - lo > .02) lo to hi else null
                            }
                        }
                        .sortedBy { it.first }
                buildList {
                    var u = 0.0
                    for ((lo, hi) in spans) {
                        if (lo > u + .005) add(Wall(w.point(u), w.point(lo)))
                        u = max(u, hi)
                    }
                    if (w.width > u + .005) add(Wall(w.point(u), w.b))
                }
            }
        }

    fun focused(key: String) =
        rooms.find { it.id == key }?.let { Plan(id, listOf(it), sample, survey, placements.filter { b -> it.contains(b.point) }) } ?: this

    companion object {
        fun from(doc: JSONObject, bindings: List<JSONObject> = emptyList()): Plan {
            require(
                doc.getString("format") == "AllLinkScan" &&
                    doc.getInt("version") == 1 &&
                    doc.getString("unit") == "m"
            )
            val rooms =
                doc.list("rooms").map { r ->
                    val shape = r.getJSONArray("floors").getJSONArray(0)
                    val points =
                        List(shape.length()) { i ->
                            shape.getJSONArray(i).let { XZ(it.getDouble(0), it.getDouble(1)) }
                        }
                    require(points.size in 3..64 && points.all { it.length.isFinite() })
                    val cuts =
                        r.list("openings").map {
                            Cut(it.segment(), it.getString("kind") == "window")
                        }
                    val items =
                        r.list("objects").map { o ->
                            val h = o.getDouble("h")
                            Furnishing(
                                o.getString("id"),
                                o.getString("kind"),
                                o.pos(),
                                o.getDouble("w"),
                                o.getDouble("d"),
                                h,
                                -o.getDouble("yaw"),
                                o.getDouble("y") - h / 2,
                            )
                        }
                    Room(
                            r.getString("id"),
                            r.getString("name"),
                            points,
                            r.list("walls").first().getDouble("h"),
                            cuts,
                            items,
                        )
                        .also { require(it.area > .1 && it.triangles.isNotEmpty()) }
                }
            require(rooms.isNotEmpty())
            // Only copy geometric fields into a shareable survey.
            val survey = JSONObject(doc, arrayOf("id","format","version","unit"))
            val clean = org.json.JSONArray()
            for (r in doc.list("rooms")) {
                val row = JSONObject(r,arrayOf("id","name","floors"))
                for (kind in listOf("walls","openings","objects")) {
                    val parts = r.list(kind).map { JSONObject(it,arrayOf("id","kind","x","y","z","w","h","d","yaw")) }
                    row.put(kind,org.json.JSONArray(parts))
                }
                clean.put(row)
            }
            survey.put("rooms",clean)
            val pins = bindings.take(256).map { b ->
                Placement(b.getString("entity_id"), b.getString("model"), b.pos(), b.getDouble("base"), b.getDouble("yaw"))
            }
            return Plan(doc.getString("id"), rooms, false, survey, pins)
        }

        fun example(): Plan {
            fun box(x: Double, z: Double, w: Double, d: Double) =
                listOf(XZ(x, z), XZ(x + w, z), XZ(x + w, z + d), XZ(x, z + d))
            fun door(z: Double) = Cut(Wall(XZ(4.5, z - .47), XZ(4.5, z + .47)), false)
            val living =
                Room(
                    "living",
                    "客厅",
                    box(0.0, 0.0, 4.5, 6.0),
                    2.75,
                    listOf(
                        door(2.55),
                        door(4.45),
                        Cut(Wall(XZ(.9, 0.0), XZ(3.7, 0.0)), true),
                        Cut(Wall(XZ(.5, 6.0), XZ(1.5, 6.0)), false),
                    ),
                    listOf(
                        Furnishing("sofa", "sofa", XZ(.74, 2.2), 2.9, 1.0, .86, -PI / 2),
                        Furnishing("coffee", "table", XZ(2.0, 2.2), .78, 1.35, .39),
                        Furnishing("tv", "television", XZ(4.28, 1.12), 1.55, .12, .9, PI / 2, .42),
                        Furnishing("cabinet", "storage", XZ(4.16, 1.12), 1.82, .39, .39, PI / 2),
                        Furnishing("table", "table", XZ(2.55, 4.92), 1.6, .8, .78),
                    ) +
                        listOf(2.15, 2.95).flatMap { x ->
                            listOf(4.29, 5.55).map { z ->
                                Furnishing("chair-" + x + "-" + z, "chair", XZ(x, z), .43, .43, .56)
                            }
                        },
                )
            val bedroom =
                Room(
                    "bed",
                    "卧室",
                    box(4.5, 0.0, 3.65, 3.4),
                    2.75,
                    listOf(door(2.55), Cut(Wall(XZ(5.4, 0.0), XZ(7.4, 0.0)), true)),
                    listOf(
                        Furnishing("bed", "bed", XZ(6.85, 1.4), 1.8, 2.16, .93, PI / 2),
                        Furnishing("wardrobe", "storage", XZ(6.84, 3.03), 2.3, .5, 2.15, PI),
                    ),
                )
            val study =
                Room(
                    "study",
                    "书房",
                    box(4.5, 3.4, 3.65, 2.6),
                    2.75,
                    listOf(door(4.45), Cut(Wall(XZ(8.15, 3.8), XZ(8.15, 5.3)), true)),
                    listOf(
                        Furnishing("desk", "table", XZ(7.6, 4.63), 1.9, .76, .76, PI / 2),
                        Furnishing("seat", "chair", XZ(6.8, 4.7), .56, .5, .76),
                        Furnishing("books", "storage", XZ(5.72, 5.65), 1.9, .43, 1.45),
                    ),
                )
            return Plan("demo", listOf(living, bedroom, study), true)
        }
    }
}

// Android scan contours are simple polygons. Preserve concave corners, both windings.
internal fun triangulate(shape: List<XZ>): List<List<XZ>> {
    val points = shape.toMutableList()
    if (points.indices.sumOf { i -> points[i].cross(points[(i + 1) % points.size]) } < 0)
        points.reverse()
    fun turn(a: XZ, b: XZ, c: XZ) = (b - a).cross(c - a)
    val result = mutableListOf<List<XZ>>()
    while (points.size >= 3) {
        var ear = false
        for (i in points.indices) {
            val a = points[(i + points.size - 1) % points.size]
            val b = points[i]
            val c = points[(i + 1) % points.size]
            val area = turn(a, b, c)
            if (area < -1e-8) continue
            if (area > 1e-8) {
                if (
                    points.any { p ->
                        p != a &&
                            p != b &&
                            p != c &&
                            turn(a, b, p) >= 0 &&
                            turn(b, c, p) >= 0 &&
                            turn(c, a, p) >= 0
                    }
                )
                    continue
                result += listOf(a, b, c)
            }
            points.removeAt(i)
            ear = true
            break
        }
        require(ear) { "墙线交叉，请核对户型" }
    }
    return result
}

internal data class Pose(
    val yaw: Double = 0.0,
    val pitch: Double = PI / 2,
    val zoom: Double = 1.0,
    val pan: XZ = origin,
) {
    companion object {
        fun initial(orbit: Boolean) = if (orbit) Pose(-.41, .86) else Pose()
    }
}

internal class Projection(
    val plan: Plan,
    val pose: Pose,
    val width: Int,
    val height: Int,
    val density: Float,
) {
    val c = cos(pose.yaw)
    val s = sin(pose.yaw)
    val cp = cos(pose.pitch)
    val sp = sin(pose.pitch)

    private fun flat(p: XZ): XZ {
        val v = (p - plan.center).rotated(pose.yaw)
        return XZ(v.x, v.z * sp)
    }

    private val points = plan.corners.map(::flat)
    private val l = points.minOf { it.x }
    private val r = points.maxOf { it.x }
    private val t = points.minOf { it.z } - 1.25 * cp
    private val b = points.maxOf { it.z }
    val scale = plan.previewSpan?.let { min(width,height) * .86 / it } ?:
        pose.zoom *
            min(
                max(10f, width - density * 34) / max(.1, r - l),
                max(10f, height - density * 28) / max(.1, b - t),
            )
    val offset = if (plan.previewSpan != null) XZ(width * .5, height * .5)
        else XZ((width - (l + r) * scale) / 2, (height - (t + b) * scale) / 2) + pose.pan

    fun project(p: XZ, y: Double = 0.0) = offset + (flat(p) - XZ(0.0, y * cp)) * scale

    fun floor(px: XZ): XZ {
        val q = (px - offset) * (1.0 / scale)
        return XZ(q.x, q.z / sp).rotated(-pose.yaw) + plan.center
    }
}
