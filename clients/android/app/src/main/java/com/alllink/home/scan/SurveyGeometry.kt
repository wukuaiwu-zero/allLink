package com.alllink.home.scan

import kotlin.math.*

/** Metres, X right, Y up, Z towards viewer, as in AllLinkScan. */
internal data class XZ(val x: Double, val z: Double) {
    operator fun plus(p: XZ) = XZ(x + p.x, z + p.z)
    operator fun minus(p: XZ) = XZ(x - p.x, z - p.z)
    operator fun times(k: Double) = XZ(x * k, z * k)
    fun dot(p: XZ) = x * p.x + z * p.z
    fun cross(p: XZ) = x * p.z - z * p.x
    val length get() = hypot(x, z)
    val angle get() = atan2(z, x)
    fun rotated(a: Double) = XZ(x * cos(a) - z * sin(a), x * sin(a) + z * cos(a))
}

internal val origin = XZ(0.0, 0.0)
internal data class Wall(val a: XZ, val b: XZ) {
    val edge = b - a
    val width = edge.length
    val tangent get() = edge * (1.0 / width)
    fun point(offset: Double) = a + tangent * offset
    fun distance(p: XZ) = (point((p - a).dot(tangent).coerceIn(0.0, width)) - p).length
}

/** Android world is east/north/up. Camera looks down the negative device Z axis.
 * Use the centre ray so floor measurements do not depend on field of view. */
internal data class Attitude(val matrix: DoubleArray) {
    val ray = XZ(-matrix[2], matrix[5])
    val vertical = -matrix[8]
    fun floor(height: Double): XZ? {
        if (vertical >= -.09 || !vertical.isFinite()) return null
        return (ray * (-height / vertical)).takeIf { it.length in .25..12.0 }
    }

    fun intersect(walls: List<Wall>, height: Double): Hit? = walls.mapIndexedNotNull { i, w ->
        val det = ray.cross(w.edge)
        if (abs(det) < 1e-6) return@mapIndexedNotNull null
        val d = w.a.cross(w.edge) / det
        val u = w.a.cross(ray) / det
        if (d < .05 || u !in -.00001..1.00001) return@mapIndexedNotNull null
        Hit(i, w.width * u.coerceIn(0.0,1.0), height + vertical * d, d)
    }.minByOrNull { it.distance }

    // Camera-to-world matrix, column major. Reference JPEG already faces upright.
    fun transform(height: Double, place: Placement): List<Double> = buildList {
        for (i in 0..2) {
            val axis = XZ(matrix[i], -matrix[i + 3]).rotated(place.angle)
            add(axis.x); add(matrix[i + 6]); add(axis.z); add(0.0)
        }
        add(place.offset.x); add(height * place.scale); add(place.offset.z); add(1.0)
    }
}

internal data class Hit(val wall: Int, val u: Double, val y: Double, val distance: Double)
internal data class Opening(val wall: Int, val kind: String, val start: Double, val end: Double,
                            val bottom: Double, val top: Double)
internal data class Furniture(val kind: String, val front: XZ, val w: Double, val h: Double,
                              val d: Double, val wall: Int)
internal data class Picture(val filename: String, val attitude: Attitude, val width: Int,
                            val height: Int, val focalPx: Double, val timestamp: Long)
internal data class Portal(val id: String, val label: String, val center: XZ, val angle: Double, val width: Double)

internal data class Placement(val scale: Double, val angle: Double, val offset: XZ) {
    fun point(local: XZ) = local.rotated(angle) * scale + offset
}

internal class SurveyGeometry(val cameraHeight: Double, var ceiling: Double) {
    val corners = mutableListOf<XZ>()
    val openings = mutableListOf<Opening>()
    val objects = mutableListOf<Furniture>()
    val photos = mutableListOf<Picture>()
    val walls get() = corners.mapIndexed { i, a -> Wall(a, corners[(i+1) % corners.size]) }
    val area get() = walls.sumOf { it.a.cross(it.b) } * .5

    fun mark(point: XZ) {
        require(corners.size < 64) { "本间最多 64 个墙角" }
        require(corners.none { (it - point).length < .18 }) { "离已有角点太近。最后一角标完后点「闭合」" }
        // A single station can only see corners in angular order. Crossing a
        // half-turn skips a wall or puts the camera outside the footprint.
        if (corners.isNotEmpty()) {
            val turn = corners.last().cross(point)
            require(abs(turn) > .01 && (corners.size < 2 || corners[0].cross(corners[1])*turn > 0)) {
                "请沿同一方向标记墙脚，可先撤销上一个点"
            }
            if (corners.size >= 2) {
                val total = (corners + point).zipWithNext { a,b -> atan2(abs(a.cross(b)),a.dot(b)) }.sum()
                require(total < 2*PI - .01) { "已绕回起点，请闭合墙线" }
            }
        }
        corners += point
    }

    fun validate() {
        require(corners.size >= 3) { "至少标记三个墙角" }
        require(abs(area) in .8..450.0 && walls.all { it.a.cross(it.b)*area > 0 && it.distance(origin) > .12 }) {
            "墙线没有围住镜头，请补齐背后的墙角或撤销重标"
        }
    }

    fun aperture(kind: String, first: Hit, last: Hit): Opening {
        require(first.wall == last.wall) { "请对准同一面墙上的另一侧" }
        val lo = min(first.u,last.u)
        val hi = max(first.u,last.u)
        val bottom = if (kind == "door") 0.0 else first.y.coerceAtLeast(0.0)
        require(hi-lo >= .18) { "开口太窄，请对准另一侧" }
        require(last.y - bottom > .18 && last.y <= ceiling + .15) { "上沿高度不合适，请重新对准或检查层高" }
        require(openings.none { it.wall == first.wall && it.start < hi && it.end > lo }) { "与已标记的门窗重叠" }
        return Opening(first.wall,kind,lo,hi,bottom,min(ceiling,last.y))
    }

    // The operator pinpoints the bottom of the front face. Retain the actual
    // dimensions after calibration and keep the back clear of the wall lining.
    fun furniturePose(item: Furniture, scale: Double): Pair<XZ,Double> {
        val wall = walls[item.wall]
        val tangent = wall.tangent
        val inward = XZ(-tangent.z,tangent.x) * if (area > 0) 1.0 else -1.0
        val depth = item.d/scale
        val gap = .08/scale
        val distance = (item.front-wall.a).dot(inward)
        val center = item.front + inward * (max(distance,depth+gap) - depth/2 - distance)
        val edges = walls
        fun inside(p: XZ): Boolean = edges.count { w ->
            (w.a.z > p.z) != (w.b.z > p.z) && p.x < w.a.x + w.edge.x*(p.z-w.a.z)/w.edge.z
        } % 2 == 1
        for (dx in listOf(-.5,.5)) for (dz in listOf(-.5,.5)) {
            val corner = center + tangent*(item.w*dx/scale) + inward*(depth*dz)
            require(inside(corner)) { "家具超出房间，请检查尺寸、位置或所选墙面" }
        }
        return center to (inward.angle-PI/2)
    }

    // A door frame is observed from opposite sides in adjoining rooms.
    // Canonical tangents use positive polygon winding, independent of sweep direction.
    fun door(i: Int, place: Placement): Portal {
        val o = openings[i]
        val w = walls[o.wall]
        val center = place.point(w.point((o.start+o.end)/2))
        val angle = w.edge.angle + (if (area < 0) PI else 0.0) + place.angle
        return Portal("", "", center, angle, (o.end-o.start)*place.scale)
    }

    fun place(scale: Double, target: Portal?, matchingDoor: Int): Placement {
        validate()
        require(scale in .65..1.5) { "校正幅度过大，请核对墙号和测量值" }
        require(openings.all { it.top*scale <= ceiling+.05 }) { "有门窗超出层高，请调整层高或墙长" }
        require(objects.all { it.h <= ceiling }) { "家具高度超过层高，请检查尺寸" }
        objects.forEach { furniturePose(it,scale) }
        if (target == null) return Placement(scale,-walls.first().edge.angle,origin)
        require(openings.getOrNull(matchingDoor)?.kind == "door") { "请先标出与上一间相通的门" }
        val local = door(matchingDoor,Placement(scale,0.0,origin))
        require(abs(local.width-target.width) < max(.18,target.width*.25)) { "两侧门宽差异过大，请检查连接门" }
        val turn = target.angle + PI - local.angle
        return Placement(scale,turn,target.center - local.center.rotated(turn))
    }
}

// Validate a copy before applying, so an invalid drag cannot damage the last
// good outline. Keep the correspondence with the camera and the undo history.
internal fun SurveyGeometry.replaceOutline(points: List<XZ>) {
    require(openings.isEmpty() && objects.isEmpty()) { "请先撤销门窗和家具标记" }
    require(points.size == corners.size) { "角点数量不一致" }
    val next = SurveyGeometry(cameraHeight, ceiling)
    points.forEach {
        require(it.length in .25..12.0) { "墙角应在镜头 0.25 至 12 米内" }
        next.mark(it)
    }
    next.validate()
    require(next.area*area > 0) { "请保持原来的标点顺序" }
    corners.clear()
    corners.addAll(next.corners)
}

// Fit one pair of axes to a rotated rectangular or orthogonal room. Average
// angle modulo 90 degrees, weighted by edge length. Never square a slanted room.
internal fun squareWalls(points: List<XZ>): List<XZ> {
    val walls = points.mapIndexed { i,p -> Wall(p,points[(i+1)%points.size]) }
    val axis = atan2(walls.sumOf { it.width*sin(4*it.edge.angle) },
        walls.sumOf { it.width*cos(4*it.edge.angle) })/4
    val local = points.map { it.rotated(-axis) }
    val horizontal = walls.map {
        val direction = it.tangent.rotated(-axis)
        require(min(abs(direction.x),abs(direction.z)) <= sin(Math.toRadians(12.0))) {
            "包含斜墙或偏差过大，请手动拖动墙角"
        }
        abs(direction.x) > abs(direction.z)
    }
    return local.mapIndexed { i, point ->
        val prev = (i+points.size-1)%points.size
        val next = (i+1)%points.size
        require(horizontal[prev] != horizontal[i]) { "有连续同向墙线，请手动调整" }
        val a = (local[prev]+point)*.5
        val b = (local[next]+point)*.5
        (if (horizontal[i]) XZ(a.x,b.z) else XZ(b.x,a.z)).rotated(axis)
    }
}
