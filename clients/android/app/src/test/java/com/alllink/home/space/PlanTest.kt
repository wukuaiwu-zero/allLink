package com.alllink.home.space

import com.alllink.home.scan.XZ
import kotlin.math.*
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class PlanTest {
    @Test
    fun cameraProjectionAndPickingAreInverse() {
        val plan = Plan.example()
        for (i in -3..3) {
            val frame = Projection(plan, Pose(i * .6, .8, 1.7, XZ(37.0, -26.0)), 1080, 690, 2.6f)
            plan.rooms.forEach { room ->
                assertTrue(room.contains(frame.floor(frame.project(room.label))))
            }
        }
        assertEquals(48.9, plan.area, 1e-6)
        assertEquals(6, plan.cuts.size)
        assertEquals(1, plan.focused("study").rooms.size)
        val data = Mesh(plan).build()
        assertTrue(data.isNotEmpty() && data.size % 21 == 0 && data.all { it.isFinite() })
    }

    @Test
    fun bothWindingsPreserveRecess() {
        val poly =
            listOf(XZ(.0, .0), XZ(4.0, .0), XZ(4.0, 2.0), XZ(3.0, 2.0), XZ(3.0, 3.0), XZ(.0, 3.0))
        for (points in listOf(poly, poly.reversed())) {
            val area = triangulate(points).sumOf { t -> (t[1] - t[0]).cross(t[2] - t[0]) / 2 }
            assertEquals(11.0, area, 1e-6)
        }
    }

    @Test
    fun savedScanKeepsWorldCoordinatesAndCuts() {
        val doc =
            JSONObject(
                """{"format":"AllLinkScan","version":1,"unit":"m","id":"p",
         "rooms":[{"id":"r","name":"厨房","floors":[[[4,0],[8,0],[8,2],[4,2]]],"walls":[{"h":2.75}],
         "openings":[{"x":5,"z":0,"yaw":0,"w":1,"kind":"window"}],
         "objects":[{"id":"t","kind":"table","x":6,"y":0.45,"z":1,"w":1,"h":0.9,"d":0.6,"yaw":0}]}]}"""
            )
        doc.getJSONArray("rooms").getJSONObject(0).put("photos",org.json.JSONArray().put("private.jpg"))
        val pin = JSONObject("""{"entity_id":"light.desk","room_id":"r","model":"lamp","x":6,"z":1,"base":0.78,"yaw":1.5}""")
        val plan = Plan.from(doc, listOf(pin))
        assertFalse(plan.survey.toString().contains("private.jpg"))
        assertEquals(XZ(6.0, 1.0), plan.focused("r").placements.single().point)
        assertEquals(8.0, plan.area, 1e-6)
        assertEquals("t", plan.rooms.first().items.first().id)
        assertEquals(11.0, plan.edges.sumOf { it.width }, 1e-6)
        assertEquals(XZ(6.0, 1.0), plan.center)
        assertThrows(IllegalArgumentException::class.java) { Plan.from(doc.put("version", 2)) }
    }
}
