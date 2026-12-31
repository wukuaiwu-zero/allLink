package com.alllink.home.scan

import kotlin.math.*
import org.junit.Test
import org.junit.Assert.*

class SurveyGeometryTest {
    private val square = listOf(XZ(-2.0,-2.0),XZ(2.0,-2.0),XZ(2.0,2.0),XZ(-2.0,2.0))
    private fun room(points: List<XZ> = square) = SurveyGeometry(1.5,2.8).apply { points.forEach(::mark) }
    // Upright portrait phone looking north, tilted down from the horizon.
    private fun pose(angle: Double) = Attitude(doubleArrayOf(
        1.0,0.0,0.0,0.0,sin(angle),-cos(angle),0.0,cos(angle),sin(angle)))

    @Test fun knownTiltAndStationHeightGiveMeters() {
        val north = pose(atan(1.5/2))
        val point = north.floor(1.5)!!
        assertEquals(0.0,point.x,1e-6)
        assertEquals(-2.0,point.z,1e-6)
        assertNull(pose(0.0).floor(1.5))
        assertNull(pose(-.2).floor(1.5))
        assertNull(pose(.1).floor(1.5))
        assertNull(pose(PI/2).floor(1.5))
    }

    @Test fun rejectDuplicateBacktrackAndMissingCorners() {
        val scan = room(square.take(2))
        assertThrows(IllegalArgumentException::class.java) { scan.mark(square[1]) }
        assertThrows(IllegalArgumentException::class.java) { scan.mark(XZ(-1.5,-2.0)) }
        assertThrows(IllegalArgumentException::class.java) { scan.validate() }
        scan.mark(square[2])
        assertThrows(IllegalArgumentException::class.java) { scan.validate() }
        scan.mark(square[3])
        scan.validate()
        assertEquals(16.0,scan.area,1e-6)
        assertThrows(IllegalArgumentException::class.java) { scan.mark(XZ(0.0,-2.0)) }
    }

    @Test fun raysHitCorrectWallAndWindowCannotCrossADoor() {
        val scan = room()
        val upper = pose(-atan(.6/2)).intersect(scan.walls,1.5)!!
        assertEquals(0,upper.wall)
        assertEquals(2.1,upper.y,1e-6)
        val lower = upper.copy(u=1.1,y=.05)
        val door = scan.aperture("door",lower,upper)
        assertEquals(.9,door.end-door.start,1e-6)
        assertEquals(0.0,door.bottom,1e-6)
        scan.openings.add(door)
        assertThrows(IllegalArgumentException::class.java) { scan.aperture("window",lower.copy(y=.8),upper) }
        assertThrows(IllegalArgumentException::class.java) { scan.aperture("door",lower,upper.copy(wall=1)) }
        val window = scan.aperture("window",lower.copy(u=3.6,y=.9),upper.copy(u=2.3))
        assertEquals(.9,window.bottom,1e-6)
    }

    @Test fun adjoiningRoomUsesSharedDoorAcrossBothSweepDirections() {
        val target = Portal("shared","客厅",XZ(0.0,-2.0),0.0,1.0)
        for (points in listOf(square,square.reversed(),square.map { it.rotated(.9) })) {
            val scan = room(points)
            scan.openings += Opening(0,"door",1.5,2.5,0.0,2.1)
            val place = scan.place(1.0,target,0)
            assertEquals(0.0,place.offset.x,1e-5)
            assertEquals(-4.0,place.offset.z,1e-5)
            assertEquals(0.0,(scan.door(0,place).center-target.center).length,1e-5)
            assertThrows(IllegalArgumentException::class.java) { scan.place(1.0,target.copy(width=2.0),0) }
        }
    }

    @Test fun fullDepthFurnitureStaysInsideEvenAfterCalibration() {
        val scan = room()
        val sofa = Furniture("sofa",XZ(0.0,-1.65),2.0,.85,.90,0)
        val (center,angle) = scan.furniturePose(sofa,1.1)
        assertEquals(.08,(center.z+2.0)*1.1-.45,1e-5)
        assertEquals(0.0,angle,1e-5)
        assertThrows(IllegalArgumentException::class.java) {
            scan.furniturePose(sofa.copy(w=5.0),1.0)
        }
    }

    @Test fun calibrationAppliesToPositionsButNotCameraRotation() {
        val scan = room(square.map { it.rotated(.9) })
        val place = scan.place(1.1,null,-1)
        val edge = place.point(scan.corners[1])-place.point(scan.corners[0])
        assertEquals(4.4,edge.x,1e-5)
        assertEquals(0.0,edge.z,1e-5)
        val matrix = pose(0.0).transform(1.5,place)
        assertEquals(1.65,matrix[13],1e-6)
        for (i in listOf(0,4,8)) assertEquals(1.0,matrix.slice(i..i+2).sumOf { it*it },1e-6)
        assertThrows(IllegalArgumentException::class.java) { scan.place(.4,null,-1) }
    }

    @Test fun rotatedNoisyRectangleCanBeCorrectedAndUndone() {
        val raw = listOf(XZ(-2.0,-1.9),XZ(2.05,-2.0),XZ(2.0,2.1),XZ(-2.03,2.0)).map { it.rotated(.73) }
        val scan = room(raw)
        scan.replaceOutline(squareWalls(raw))
        scan.walls.forEachIndexed { i,w ->
            assertEquals(0.0,w.edge.dot(scan.walls[(i+1)%4].edge),1e-6)
        }
        assertEquals(16.0,abs(scan.area),.5)
        scan.replaceOutline(raw)
        assertEquals(raw,scan.corners)
    }

    @Test fun rejectSlantedOrDamagedOutlineWithoutMutatingScan() {
        val scan = room()
        assertThrows(IllegalArgumentException::class.java) { squareWalls(square.take(3)) }
        assertThrows(IllegalArgumentException::class.java) { scan.replaceOutline(square.reversed()) }
        assertThrows(IllegalArgumentException::class.java) { scan.replaceOutline(square.dropLast(1)+origin) }
        scan.openings += Opening(1,"door",.4,1.3,0.0,2.0)
        assertThrows(IllegalArgumentException::class.java) { scan.replaceOutline(square) }
        assertEquals(square,scan.corners)
    }
}
