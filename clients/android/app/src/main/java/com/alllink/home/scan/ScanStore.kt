package com.alllink.home.scan

import android.content.Context
import android.util.AtomicFile
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.OutputStream
import java.time.Instant
import java.util.UUID
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.math.*

internal fun uuid() = UUID.randomUUID().toString()
internal fun JSONObject.records(key: String): List<JSONObject> {
    val rows = getJSONArray(key)
    return List(rows.length()) { rows.getJSONObject(it) }
}
internal fun JSONObject.pos() = XZ(getDouble("x"), getDouble("z"))
internal fun JSONObject.segment(): Wall {
    val angle = -getDouble("yaw")
    val half = XZ(cos(angle),sin(angle)) * (getDouble("w")/2)
    return Wall(pos()-half,pos()+half)
}

internal data class ScanProject(val folder: File, val data: JSONObject) {
    val rooms = data.records("rooms")
    val id = data.getString("id")
    val title get() = rooms.joinToString(" · ") { it.getString("name") }
    val photos = rooms.flatMap { it.records("photos") }
    val doors: List<Portal> get() {
        val used = rooms.mapNotNull { it.optString("linkedDoor").takeIf(String::isNotBlank) }.toSet()
        return rooms.flatMap { r ->
            r.records("openings").filter { it.getString("kind") == "door" }.mapIndexedNotNull { i, o ->
                val id = o.getString("id")
                if (id in used || o.optBoolean("connected")) null else Portal(
                    id, r.getString("name")+" · 门 "+(i+1), o.pos(), o.getDouble("tangent"), o.getDouble("w"))
            }
        }
    }

    private fun svg(): String {
        val walls = rooms.flatMap { it.records("walls") }
        val edges = walls.flatMap { listOf(it.segment().a,it.segment().b) }
        val x = edges.minOf { it.x }-.4
        val z = edges.minOf { it.z }-.4
        val w = edges.maxOf { it.x }+.4-x
        val h = edges.maxOf { it.z }+.4-z
        return buildString {
            append("""<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${(1200*h/w).toInt()}" viewBox="$x $z $w $h">""")
            append("""<rect x="$x" y="$z" width="$w" height="$h" fill="#faf9f6"/>""")
            fun segment(edge: Wall, color:String, width:Double) {
                append("""<path d="M ${edge.a.x} ${edge.a.z} L ${edge.b.x} ${edge.b.z}" stroke="$color" stroke-width="$width"/>""")
            }
            rooms.flatMap { it.records("objects") }.forEach {
                val p = it.pos()
                val a = -Math.toDegrees(it.getDouble("yaw"))
                val dx = it.getDouble("w")
                val dz = it.getDouble("d")
                append("""<rect x="${-dx/2}" y="${-dz/2}" width="$dx" height="$dz" transform="translate(${p.x} ${p.z}) rotate($a)" fill="#ded9ce"/>""")
            }
            walls.forEach { segment(it.segment(),"#293546",.10) }
            rooms.flatMap { it.records("openings") }.forEach {
                segment(it.segment(), if (it.getString("kind") == "door") "#cf721d" else "#008ac0", .115)
            }
            rooms.forEachIndexed { r, room ->
                val t = room.getJSONArray("station")
                val center = XZ(t.getDouble(0),t.getDouble(1))
                val pictures = room.records("photos")
                pictures.forEachIndexed { i, image ->
                    val pose = image.getJSONArray("transform")
                    val dir = XZ(-pose.getDouble(8),-pose.getDouble(10))
                    val p = center + dir * (.55/max(.01,dir.length))
                    segment(Wall(center,p),"#147a6e",.025)
                    append("""<circle cx="${p.x}" cy="${p.z}" r=".115" fill="#147a6e"/><text x="${p.x}" y="${p.z+.035}" text-anchor="middle" font-size=".102" fill="white">${r+1}.${i+1}</text>""")
                }
            }
            append("</svg>")
        }
    }

    fun export(output: OutputStream) {
        ZipOutputStream(output.buffered()).use { zip ->
            fun entry(name: String, write: () -> Unit) {
                zip.putNextEntry(ZipEntry(name))
                write()
                zip.closeEntry()
            }
            entry("scan.json") { zip.write(data.toString(2).toByteArray()) }
            entry("floorplan.svg") { zip.write(svg().toByteArray()) }
            for (photo in photos) {
                val path = photo.getString("path")
                entry(path) { File(folder,path).inputStream().use { it.copyTo(zip) } }
            }
        }
    }
}

internal class ScanStore(context: Context) {
    private val root = File(context.noBackupFilesDir, "scans")
    private val drafts = File(context.cacheDir, "scan-drafts")

    fun staging(roomId: String): File = File(drafts,roomId).apply { mkdirs() }
    private fun read(folder: File) = ScanProject(folder,
        JSONObject(AtomicFile(File(folder,"scan.json")).readFully().decodeToString()))

    fun projects(): List<ScanProject> = root.listFiles().orEmpty().mapNotNull {
        runCatching { read(it) }.getOrNull()
    }.sortedByDescending { it.data.getString("updated") }

    fun project(id: String): ScanProject = read(File(root,UUID.fromString(id).toString()))

    fun save(old: ScanProject?, roomId: String, name: String, scan: SurveyGeometry, scale: Double,
             target: Portal?, matching: Int) {
        val placement = scan.place(scale,target,matching)
        val room = encodeRoom(roomId,name,scan,placement,target,matching)
        val time = Instant.now().toString()
        val previous = old?.let { project(it.id) }
        require(previous == null || previous.rooms.size < 16) { "已达 16 间，请新建项目" }
        require(target == null || previous?.doors?.any { it.id == target.id } == true) { "连接门已被使用" }
        val data = previous?.data ?: JSONObject().put("format","AllLinkScan").put("version",1)
            .put("unit","m").put("id",uuid()).put("created",time).put("rooms",JSONArray())
        val folder = File(root,data.getString("id"))
        val staging = File(drafts,roomId)
        check(scan.photos.all { File(staging,it.filename).length() > 0 }) { "临时照片已失效，请重扫本间" }
        val total = folder.walk().sumOf { it.length() } + staging.walk().sumOf { it.length() }
        require(total <= 230L*1024*1024) { "项目超过 230 MB，请减少照片或新建项目" }
        data.put("updated",time).getJSONArray("rooms").put(room)
        val count = data.records("rooms").sumOf { r ->
            r.getJSONArray("walls").length()*2 + r.getJSONArray("objects").length() +
                r.getJSONArray("openings").length() + r.getJSONArray("photos").length()
        }
        require(count <= 5000) { "已达单个户型的导入上限，请新建项目" }
        val bytes = data.toString().toByteArray()
        folder.mkdirs()
        val dest = File(folder,roomId)
        val manifest = AtomicFile(File(folder,"scan.json"))
        if (scan.photos.isNotEmpty()) check(staging.renameTo(dest)) { "无法保存照片，请检查可用空间" }
        try {
            val output = manifest.startWrite()
            try {
                output.write(bytes)
                manifest.finishWrite(output)
            } catch (e: Exception) {
                manifest.failWrite(output)
                throw e
            }
        } catch (e: Exception) {
            if (dest.exists()) dest.renameTo(staging)
            throw e
        }
    }

    private fun encodeRoom(id: String, name: String, scan: SurveyGeometry, place: Placement,
                           target: Portal?, matching: Int): JSONObject {
        val scale = place.scale
        fun element(kind: String, p: XZ, y: Double, w: Double, h: Double, d: Double, angle: Double): JSONObject {
            val center = place.point(p)
            return JSONObject().put("kind",kind).put("id",uuid()).put("confidence","medium")
                .put("x",center.x).put("y",y).put("z",center.z).put("w",w).put("h",h).put("d",d)
                .put("yaw", atan2(-sin(angle+place.angle),cos(angle+place.angle)))
        }
        val lines = scan.walls
        val walls = lines.map { w ->
            element("wall",w.point(w.width/2),scan.ceiling/2,w.width*scale,scan.ceiling,.0,w.edge.angle)
        }
        val openings = scan.openings.mapIndexed { i, o ->
            val wall = lines[o.wall]
            val here = scan.door(i,place)
            val pair = target != null && matching == i
            val top = min(scan.ceiling,o.top*scale)
            val bottom = o.bottom*scale
            element(o.kind,wall.point((o.start+o.end)/2),(bottom+top)/2,
                if (pair) target!!.width else here.width,top-bottom,0.0,wall.edge.angle)
                .put("parent",walls[o.wall].getString("id")).put("tangent",here.angle).put("connected",pair)
        }
        val objects = scan.objects.map { o ->
            val (center, angle) = scan.furniturePose(o,scale)
            element(o.kind,center,o.h/2,o.w,o.h,o.d,angle)
        }
        val photos = scan.photos.map { img ->
            val f = img.focalPx
            JSONObject().put("path",id+"/"+img.filename)
                .put("transform",JSONArray(img.attitude.transform(scan.cameraHeight,place)))
                .put("width",img.width).put("height",img.height).put("orientation",1)
                .put("intrinsics",JSONArray(listOf(f,0,0,0,f,0,img.width/2.0,img.height/2.0,1)))
                .put("timestamp",img.timestamp/1000.0)
        }
        val floor = scan.corners.map { place.point(it) }.map { JSONArray(listOf(it.x,it.z)) }
        return JSONObject().put("id",id).put("name",name).put("source","android-fixed-station")
            .put("linkedDoor",target?.id).put("station",JSONArray(listOf(place.offset.x,place.offset.z)))
            .put("walls",JSONArray(walls)).put("floors",JSONArray().put(JSONArray(floor)))
            .put("openings",JSONArray(openings)).put("objects",JSONArray(objects)).put("photos",JSONArray(photos))
    }
}

internal const val HOME_PLAN = "home-project"

// Never serialize the camera poses, JPEG paths or source files into the WebView.
object HomePlan {
    @JvmStatic fun selected(context: Context): String? {
        val id = context.getSharedPreferences("scan", Context.MODE_PRIVATE)
            .getString(HOME_PLAN,null) ?: return null
        return runCatching {
            val scan = ScanStore(context).project(id)
            scan.rooms.forEach { it.put("photos", JSONArray()).remove("station") }
            scan.data.toString()
        }.getOrNull()
    }
}
