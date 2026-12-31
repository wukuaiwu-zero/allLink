package com.alllink.home.space

import com.alllink.home.scan.*
import kotlin.math.*

/** One interleaved position/color buffer, in metres relative to the plan centre. */
internal class Mesh(private val plan: Plan, private val meshes: Map<String, ShortArray> = emptyMap()) {
    private var data = FloatArray(32768)
    private var size = 0

    private fun vertex(p: XZ, y: Double, rgb: Int, shade: Float) {
        if (size + 7 > data.size) data = data.copyOf(data.size * 2)
        data[size++] = (p.x - plan.center.x).toFloat()
        data[size++] = y.toFloat()
        data[size++] = (p.z - plan.center.z).toFloat()
        for (shift in 16 downTo 0 step 8) data[size++] = ((rgb shr shift) and 255) * shade / 255f
        data[size++] = 1f
    }

    private fun box(
        p: XZ,
        base: Double,
        w: Double,
        d: Double,
        h: Double,
        angle: Double,
        color: Int,
    ) {
        val shape =
            listOf(XZ(-w, -d), XZ(w, -d), XZ(w, d), XZ(-w, d)).map { p + (it * .5).rotated(angle) }
        val top = base + h
        for (i in shape.indices) {
            val a = shape[i]
            val b = shape[(i + 1) % 4]
            val shade =
                (.81 + .09 * sin(angle + i * PI / 2) - .07 * cos(angle + i * PI / 2)).toFloat()
            vertex(a, base, color, shade)
            vertex(b, base, color, shade)
            vertex(a, top, color, shade)
            vertex(a, top, color, shade)
            vertex(b, base, color, shade)
            vertex(b, top, color, shade)
        }
        for (i in intArrayOf(0, 1, 2, 0, 2, 3)) vertex(shape[i], top, color, 1f)
    }

    private fun furniture(o: Furnishing) {
        val w = o.w
        val d = o.d
        val h = o.h
        fun part(x: Double, z: Double, y: Double, bw: Double, bd: Double, bh: Double, rgb: Int) {
            box(o.center + XZ(x, z).rotated(o.angle), o.base + y, bw, bd, bh, o.angle, rgb)
        }
        val oak = 0xAD7C54
        part(0.0, 0.0, .006, w + .07, d + .07, .004, 0xA69583)
        when (o.kind) {
            "bed" -> {
                part(0.0, 0.0, .04, w, d, h * .42, 0xFBF8EE)
                part(0.0, -d * .46, 0.0, w, .12, h, oak)
                part(0.0, d * .16, h * .45, w, d * .66, h * .14, 0x9BB6B2)
                part(0.0, d * .28, h * .59, w, d * .18, .032, 0xE2D5BF)
                for (s in listOf(-1, 1)) part(
                    w * .24 * s,
                    -d * .31,
                    h * .46,
                    w * .42,
                    d * .2,
                    .12,
                    0xFFFFF8,
                )
            }
            "sofa" -> {
                part(0.0, 0.0, .05, w, d, h * .44, 0xAC9380)
                part(0.0, -d * .4, .0, w, d * .2, h, 0xC6B39C)
                for (s in listOf(-1, 1)) part(w * .46 * s, 0.0, 0.0, w * .08, d, h * .74, 0xD6C6AD)
                for (i in -1..1) part(
                    w * .28 * i,
                    d * .08,
                    h * .44,
                    w * .272,
                    d * .78,
                    h * .19,
                    0xE8DFD2,
                )
            }
            "television" -> {
                part(.0, .0, .0, w, d, h, 0x191D22)
                part(.0, .0, h * .07, w * .95, d + .009, h * .86, 0x354452)
            }
            "chair",
            "table" -> {
                val chair = o.kind == "chair"
                val seat = if (chair) h * .56 else h
                for (i in listOf(-1, 1)) for (j in listOf(-1, 1)) part(
                    w * .39 * i,
                    d * .39 * j,
                    .0,
                    .055,
                    .055,
                    seat,
                    0x785A43,
                )
                part(.0, .0, max(0.0, seat - .09), w, d, .09, if (chair) 0x9DAE9C else 0xCA9865)
                if (chair) part(.0, -d * .45, seat, w, .07, h - seat, 0x75948B)
            }
            else -> {
                part(
                    .0,
                    .0,
                    .0,
                    w,
                    d,
                    min(h, 1.53),
                    if (o.kind == "storage") 0xC5A888 else 0xEEE7D9,
                )
                if (o.kind == "storage" && w > 1)
                    part(.0, .0, .01, .016, d + .01, min(h, 1.53), 0x927B66)
            }
        }
    }

    private fun device(pin: Placement) {
        val faces = meshes[pin.model] ?: return
        for (i in faces.indices step 12) {
            val rgb = (faces[i+9].toInt() shl 16) or (faces[i+10].toInt() shl 8) or faces[i+11].toInt()
            val shade = if (faces[i+1] == faces[i+4] && faces[i+4] == faces[i+7]) 1f else .86f
            for (j in i..i+6 step 3) {
                val local = XZ(faces[j] / 10000.0, faces[j+2] / 10000.0)
                vertex(pin.point + local.rotated(-pin.yaw), pin.displayBase + faces[j+1]/10000.0,rgb,shade)
            }
        }
    }

    fun build(): FloatArray {
        if (plan.previewSpan != null) {
            plan.placements.forEach(::device)
            return data.copyOf(size)
        }
        val tones = intArrayOf(0xF3DDC0, 0xEAD3B5, 0xDAE4DB)
        for ((i, room) in plan.rooms.withIndex()) {
            for (tri in room.triangles) for (p in tri) vertex(p, 0.0, tones[i % tones.size], 1f)
            room.items.filterNot { o -> o.kind == "television" && plan.placements.any {
                it.model == "tv" && (it.point-o.center).length < .4
            } }.forEach(::furniture)
        }
        for (pin in plan.placements) {
            if (size > 1500000) break
            device(pin)
        }
        for (w in plan.edges) {
            val p = w.point(w.width / 2)
            box(p, -.14, w.width + .035, .13, 1.12, w.edge.angle, 0xEDE8DC)
            box(p, .98, w.width + .045, .145, .028, w.edge.angle, 0xFFFDF6)
            box(p, .0, w.width, .15, .08, w.edge.angle, 0xB9A88E)
        }
        for ((w, window) in plan.cuts) {
            val p = w.point(w.width / 2)
            val a = w.edge.angle
            box(p, -.14, w.width, .12, .145, a, 0xB9895D)
            if (window) {
                box(p, .0, w.width, .12, .55, a, 0xEBE3D5)
                box(p, .55, w.width, .065, .44, a, 0x71C6DB)
                box(p, .99, w.width, .12, .028, a, 0xFFFCF0)
                box(p, .54, .045, .1, .45, a, 0xFFFFFF)
            }
            for (end in listOf(w.a, w.b)) box(
                end,
                .0,
                .045,
                .15,
                1.02,
                a,
                if (window) 0xF6F7EE else 0xAA7750,
            )
        }
        return data.copyOf(size)
    }
}
