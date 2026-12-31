package com.alllink.home.scan

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.pm.PackageManager
import android.graphics.*
import android.os.Bundle
import android.view.*
import android.widget.*
import java.io.File
import java.util.Locale
import kotlin.math.*

class RoomScanActivity: Activity() {
    private val store by lazy { ScanStore(this) }
    private val roomId = uuid()
    private val roomName by lazy { intent.getStringExtra("room") ?: "房间" }
    private val project by lazy { intent.getStringExtra("project")?.let { store.project(it) } }
    private val pair by lazy { project?.doors?.firstOrNull { it.id == intent.getStringExtra("door") } }
    private val scan by lazy { SurveyGeometry(intent.getDoubleExtra("camera",1.45),intent.getDoubleExtra("ceiling",2.7)) }
    private val draft by lazy { store.staging(roomId) }
    private lateinit var camera: ScanCamera
    private lateinit var overlay: AimOverlay
    private lateinit var map: FloorSketch
    private lateinit var title: TextView
    private lateinit var status: TextView
    private lateinit var readout: TextView
    private lateinit var actions: LinearLayout
    private lateinit var hint: TextView
    private var closed = false
    private var task = "floor"
    private var initial: Hit? = null
    private var ready = false
    private var failed = false
    private var busy = false
    private var interrupted = false
    private var resumed = false
    private var lastDraw = 0L
    private val undo = mutableListOf<() -> Unit>()

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        window.statusBarColor = DARK
        window.navigationBarColor = DARK
        window.decorView.systemUiVisibility = 0
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (state != null || runCatching { project }.isFailure || (project != null && pair == null)) {
            message("扫描已中断，请重新开始本间。已保存项目不受影响。")
            finish()
            return
        }
        val preview = TextureView(this)
        overlay = AimOverlay(this).apply { cameraHeight = scan.cameraHeight }
        map = FloorSketch(this,true).apply { draft = scan; background = rounded(SLATE,14) }
        title = label(roomName,19,Color.WHITE,true).apply { isSingleLine = true }
        status = label("",13,MINT,true)
        readout = label("正在启动相机…",14,Color.WHITE,true).apply {
            gravity = Gravity.CENTER
            background = rounded(0xb810202a.toInt(),20)
            setPadding(dp(16),dp(9),dp(16),dp(9))
        }
        hint = label("",14,Color.WHITE).apply { gravity = Gravity.CENTER; minHeight = dp(46) }
        actions = column()
        val content = column().apply {
            setBackgroundColor(DARK)
            stack(row().apply {
                setPadding(dp(14),dp(8),dp(14),dp(8))
                cell(action("退出",SLATE) { leave() },.9f)
                cell(column().apply { stack(title); stack(status,4) },2.55f,12)
                cell(action("撤销",SLATE) { reverse() },.9f)
            })
            stack(FrameLayout(this@RoomScanActivity).apply {
                addView(preview,FrameLayout.LayoutParams(-1,-1))
                addView(this@RoomScanActivity.overlay,FrameLayout.LayoutParams(-1,-1))
                addView(map,FrameLayout.LayoutParams(dp(124),dp(112),Gravity.TOP or Gravity.END).apply {
                    topMargin = dp(12); marginEnd = dp(12)
                })
                addView(readout,FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply {
                    bottomMargin = dp(12)
                })
            },0,0,1f)
            stack(column().apply {
                setPadding(dp(13),dp(2),dp(13),dp(14))
                stack(hint)
                stack(actions,4)
            })
        }
        setContentView(content)
        camera = ScanCamera(this,preview,::cameraError,::update)
        controls()
        if (!permitted()) requestPermissions(arrayOf(Manifest.permission.CAMERA),51)
    }

    private fun permitted() = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    override fun onRequestPermissionsResult(code:Int,permissions:Array<out String>,results:IntArray) {
        super.onRequestPermissionsResult(code,permissions,results)
        if (code != 51) return
        if (!permitted()) {
            message("未授权相机。可在系统设置中允许 AllLink 使用相机后再试。")
            finish()
        } else if (resumed) camera.start()
    }
    override fun onResume() {
        super.onResume()
        resumed = true
        if (isFinishing || !::camera.isInitialized || !permitted() || failed) return
        if (interrupted) {
            interrupted = false
            // A game rotation vector may restart in a new frame after a pause.
            // Do not silently combine bearings from two different stations.
            if (closed) {
                AlertDialog.Builder(this).setTitle("相机跟踪已中断")
                    .setMessage("可保存已闭合的户型，或放弃本间重新扫描。")
                    .setCancelable(false).setNegativeButton("放弃本间") { _,_ -> leave() }
                    .setPositiveButton("核对并保存") { _,_ -> review() }.show()
            } else {
                AlertDialog.Builder(this).setTitle("需要重新定位")
                    .setMessage("离开相机后方向基准可能改变，本间需要重新标点。")
                    .setCancelable(false).setNegativeButton("退出") { _,_ -> finish() }
                    .setPositiveButton("重新标点") { _,_ -> reset() }.show()
            }
            return
        }
        camera.start()
        hint.postDelayed({
            if (resumed && !ready && !isFinishing && !failed && permitted())
                cameraError("未收到相机或方向数据，请检查系统权限后重试。")
        },12000)
    }
    override fun onPause() {
        resumed = false
        if (::camera.isInitialized) {
            if (scan.corners.isNotEmpty() || scan.photos.isNotEmpty()) interrupted = true
            ready = false
            camera.stop()
        }
        super.onPause()
    }

    override fun onDestroy() {
        if (::camera.isInitialized) camera.stop()
        if (!busy) draft.deleteRecursively()
        super.onDestroy()
    }
    override fun onBackPressed() { leave() }

    private fun reset() {
        scan.corners.clear()
        scan.photos.clear()
        scan.openings.clear()
        scan.objects.clear()
        undo.clear()
        draft.listFiles()?.forEach { it.delete() }
        initial = null
        task = "floor"
        closed = false
        controls()
        camera.start()
    }

    private fun cameraError(reason: String) {
        if (isFinishing || failed || !resumed) return
        failed = true
        ready = false
        camera.stop()
        readout.text = "相机已暂停"
        AlertDialog.Builder(this).setTitle("暂时无法扫描").setMessage(reason)
            .setPositiveButton("知道了") { _,_ -> if (!closed) finish() }
            .setCancelable(false).show()
    }

    private fun leave() {
        if (busy) return
        if (scan.corners.isEmpty() && scan.photos.isEmpty()) { finish(); return }
        AlertDialog.Builder(this).setTitle("放弃本间扫描？")
            .setMessage("本间未保存的标点和照片将丢失，已保存房间不受影响。")
            .setNegativeButton("取消",null).setPositiveButton("放弃本间") { _,_ -> finish() }.show()
    }

    private fun controls() {
        status.text = if (busy) "正在保存…" else if (closed)
            "约 "+abs(scan.area).m()+" ㎡  ·  "+scan.openings.size+" 门窗  ·  "+scan.photos.size+" 照片"
            else scan.corners.size.toString()+" 个墙角  ·  "+scan.photos.size+" 张照片"
        hint.text = when (task) {
            "floor" -> when (scan.corners.size) {
                0 -> "保持镜头高度 "+(scan.cameraHeight*100).roundToInt()+" cm，瞄准两面墙与地面相交的角"
                1,2 -> "镜头留在原位，按顺序标记下一个墙脚"
                else -> "继续沿同一方向标点，最后一角标完后闭合"
            }
            "door" -> if(initial == null) "对准门框一侧底部" else "对准同一扇门另一侧的上角"
            "window" -> if(initial == null) "对准窗框一侧的下角" else "对准同一扇窗另一侧的上角"
            "ceiling" -> "对准墙面与天花板的交线，测量层高"
            "item" -> "对准家具正面底边中点与地面的交点"
            else -> if (pair != null && scan.openings.none { it.kind == "door" }) "请标出与「"+pair!!.label+"」相通的门"
                else "站位不变，对准门窗或家具标记，也可拍照留存"
        }
        map.refreshOutline(closed)
        overlay.markers = scan.corners.map { it to 0.0 } + scan.openings.flatMap {
            val wall = scan.walls[it.wall]
            listOf(wall.point(it.start) to it.bottom,wall.point(it.end) to it.top)
        } + scan.objects.map { it.front to 0.0 }
        actions.removeAllViews()
        if (busy) return
        fun soft(name:String, click:()->Unit) = action(name,SLATE,Color.WHITE,click)
        fun primary(name:String, click:()->Unit) = action(name,MINT,DARK,click)
        if (task == "detail") {
            actions.stack(row().apply {
                cell(soft("标门") { choose("door") })
                cell(soft("标窗") { choose("window") })
                cell(soft("家具") { choose("item") })
                cell(soft("测层高") { choose("ceiling") })
            })
            actions.stack(row().apply {
                cell(soft("拍照") { photo() })
                if (scan.openings.isEmpty() && scan.objects.isEmpty())
                    cell(soft("调墙角") { adjustOutline() })
                cell(primary("完成本间") { review() },1.45f)
            },8)
        } else {
            actions.stack(row().apply {
                if (!closed) {
                    cell(soft("拍照") { photo() })
                    cell(primary("标墙角") { mark() },1.5f)
                    cell(soft("闭合") {
                        attempt {
                            scan.validate()
                            undo += { closed = false; task = "floor" }
                            closed = true
                            choose("detail")
                        }
                    })
                } else {
                    cell(soft("取消") { choose("detail") })
                    val name = when (task) {
                        "item" -> "标记家具"
                        "ceiling" -> "测量"
                        else -> if (initial == null) "标下角" else "标对角"
                    }
                    cell(primary(name) { mark() },1.6f)
                }
            })
        }
    }

    private fun choose(mode:String) {
        task = mode
        initial = null
        controls()
    }

    private fun update(pose: Attitude) {
        ready = true
        val now = System.nanoTime()
        if (busy || now-lastDraw < 33_000_000L) return
        lastDraw = now
        val floor = pose.floor(scan.cameraHeight)
        val hit = if (closed) pose.intersect(scan.walls,scan.cameraHeight) else null
        val low = !closed || task == "item"
        val reading = when {
            low && floor == null -> "请向下瞄准可见墙脚"
            low -> "距落点约 "+floor!!.length.m()+" m"
            hit == null -> "请对准墙面"
            task == "detail" -> "墙 "+(hit.wall+1)+"  ·  宽约 "+scan.walls[hit.wall].width.m()+" m"
            else -> "墙 "+(hit.wall+1)+"  ·  高约 "+hit.y.m()+" m"
        }
        if (readout.text != reading) readout.text = reading
        overlay.pose = pose
        overlay.focal = camera.focal
        overlay.canMark = if (low) floor != null else hit != null
        overlay.invalidate()
        map.aim = pose.ray
        map.invalidate()
    }

    private fun attempt(action:()->Unit) {
        if (busy) return
        try { action() } catch (e: IllegalArgumentException) { message(e.message ?: "请重试") }
    }

    private fun mark() = attempt {
        val attitude = requireNotNull(camera.current()) { "请等相机和方向传感器就绪" }
        if (!closed || task == "item") {
            val p = requireNotNull(attitude.floor(scan.cameraHeight)) { "向下对准地面，落点距离应在 0.25 至 12 米之间" }
            if (!closed) {
                scan.mark(p)
                undo += { scan.corners.removeAt(scan.corners.lastIndex) }
                controls()
            } else {
                val hit = requireNotNull(attitude.intersect(scan.walls,scan.cameraHeight))
                require(p.length <= scan.walls[hit.wall].point(hit.u).length+.05) { "落点超出了房间" }
                furniture(p)
            }
        } else {
            val hit = requireNotNull(attitude.intersect(scan.walls,scan.cameraHeight)) { "请对准墙面" }
            when {
                task == "ceiling" -> {
                    require(hit.y in 1.5..6.5 && hit.y > scan.cameraHeight) { "请对准天花板与墙的交线" }
                    val old = scan.ceiling
                    scan.ceiling = hit.y
                    undo += { scan.ceiling = old }
                    message("层高约 "+hit.y.m()+" 米，可在保存前修改")
                    choose("detail")
                }
                initial == null -> {
                    require(hit.y < scan.ceiling && hit.y > -.4) { "请对准下角" }
                    initial = hit
                    controls()
                }
                else -> {
                    require(scan.openings.size < 64) { "本间门窗已达上限" }
                    val cut = scan.aperture(task,initial!!,hit)
                    scan.openings += cut
                    undo += { scan.openings.removeAt(scan.openings.lastIndex) }
                    message("已标记，宽约 "+(cut.end-cut.start).m()+" 米")
                    choose("detail")
                }
            }
        }
        overlay.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
    }

    private fun reverse() {
        if (busy) return
        when {
            closed && task != "detail" -> { initial = null; task = "detail" }
            undo.isNotEmpty() -> undo.removeAt(undo.lastIndex).invoke()
            closed -> { closed = false; task = "floor" }
            scan.corners.isNotEmpty() -> scan.corners.removeAt(scan.corners.lastIndex)
            else -> message("还没有标点")
        }
        controls()
    }

    private fun photo() {
        if (busy) return
        if (scan.photos.size >= 100) { message("本间最多 100 张照片"); return }
        val name = String.format(Locale.US,"photo-%03d.jpg",scan.photos.size+1)
        val pair = runCatching { camera.photograph(name) }.getOrNull()
        if (pair == null) { message("请等相机就绪后拍照"); return }
        val (image,bitmap) = pair
        val file = File(draft,name)
        busy = true
        controls()
        Thread {
            val saved = runCatching {
                file.outputStream().buffered().use { check(bitmap.compress(Bitmap.CompressFormat.JPEG,92,it)) }
            }
            bitmap.recycle()
            runOnUiThread {
                busy = false
                if (isDestroyed) { draft.deleteRecursively(); return@runOnUiThread }
                if (saved.isSuccess) {
                    scan.photos += image
                    undo += { scan.photos.remove(image); file.delete(); Unit }
                    overlay.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                    message("已拍 "+scan.photos.size+" 张，完成本间后保存")
                } else { file.delete(); message("拍照失败，请检查存储空间") }
                controls()
            }
        }.start()
    }

    private fun furniture(point: XZ) {
        if (scan.objects.size >= 90) { message("本间家具已达上限"); return }
        val kinds = listOf("sofa","bed","table","storage","chair","toilet","sink","refrigerator","television")
        val names = listOf("沙发","床","桌子","柜子","椅子","马桶","洗手盆","冰箱","电视")
        val sizes = listOf("200 90 85","150 200 90","130 75 75","120 55 210","45 46 85","45 70 75",
            "70 50 85","80 70 180","110 8 65")
        val item = choices(names)
        val dims = List(3) { field("") }
        item.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onNothingSelected(parent: AdapterView<*>) = Unit
            override fun onItemSelected(parent: AdapterView<*>,view: View?,i:Int,id:Long) {
                sizes[i].split(' ').forEachIndexed { j, value -> dims[j].setText(value) }
            }
        }
        val walls = scan.walls
        val face = choices(walls.indices.map { "正面平行于墙 "+(it+1) })
        face.setSelection(walls.indices.minBy { walls[it].distance(point) })
        val fields = form().apply {
            stack(label("类型及参考尺寸，请按实物修改",14,MUTED))
            stack(item); stack(face)
            stack(label("宽 × 深 × 高（厘米）",14,MUTED),12)
            stack(row().apply { dims.forEach { cell(it) } })
            stack(label("按实物尺寸摆放，背面超出所选墙体时自动贴墙。",13,MUTED),8)
        }
        formDialog("放置家具",fields,"添加") {
            val w = dims[0].cm(10.0,600.0,"宽度")
            val d = dims[1].cm(3.0,450.0,"深度")
            val h = dims[2].cm(10.0,scan.ceiling*100,"高度")
            val measured = Furniture(kinds[item.selectedItemPosition],point,w,h,d,face.selectedItemPosition)
            scan.furniturePose(measured,1.0)
            scan.objects += measured
            undo += { scan.objects.removeAt(scan.objects.lastIndex) }
            choose("detail")
        }
    }

    private fun adjustOutline() {
        val previous = scan.corners.toList()
        val editor = OutlineEditor(this,previous)
        val fields = form().apply {
            stack(label("拖动绿点微调，黑点是镜头。正交房间可按主墙方向吸附。请在标门窗、家具前完成调整。",14,MUTED))
            stack(editor,10,278)
            stack(row().apply {
                cell(action("恢复原状",PAPER,TEAL) { editor.restore() })
                cell(action("直角校正") { editor.align() })
            },10)
        }
        formDialog("调整墙角",fields,"应用") {
            scan.replaceOutline(editor.points)
            if (scan.corners != previous) undo += { scan.replaceOutline(previous) }
            controls()
        }
    }

    private fun review() {
        if (busy) return
        val source = pair
        val doors = scan.openings.indices.filter { scan.openings[it].kind == "door" }
        if (source != null && doors.isEmpty()) { message("请标记与上一间相通的门"); return }
        val link = choices(doors.mapIndexed { i,index ->
            val gap = scan.openings[index]
            "门 "+(i+1)+"  ·  墙 "+(gap.wall+1)+"  ·  "+(gap.end-gap.start).m()+" m"
        })
        val walls = scan.walls
        val which = choices(walls.mapIndexed { i,w ->
            "墙 "+(i+1)+"（"+(i+1)+" → "+((i+1)%walls.size+1)+"）  ·  "+w.width.m()+" m"
        })
        val length = field("").apply { hint = "选填，输入所选墙的实测厘米数" }
        val height = field((scan.ceiling*100).roundToInt().toString())
        val summary = form().apply {
            stack(label(roomName+"  ·  约 "+abs(scan.area).m()+" ㎡",17,TEAL,true))
            stack(label(walls.size.toString()+" 面墙 · "+scan.openings.size+" 门窗 · "+
                scan.objects.size+" 件家具 · "+scan.photos.size+" 张照片",13,MUTED),6)
            stack(FloorSketch(this@RoomScanActivity).apply { draft=scan; refreshOutline(true) },6,140)
            if (source != null) {
                stack(label("本间哪扇门连接「"+source.label+"」？",14,TEAL,true),8)
                stack(link)
            }
            stack(label("层高（厘米）",14,MUTED),6); stack(height)
            stack(label("按一面墙的实测长度等比校正",14,MUTED),8)
            stack(which); stack(length)
            stack(label("墙长和面积为估算值。照片与项目将一起保存在本机。",13,MUTED),8)
        }
        formDialog("核对户型",summary,"保存本间") {
            val scale = if (length.text.isBlank()) 1.0 else length.cm(18.0,2500.0,"墙长")/walls[which.selectedItemPosition].width
            val matching = if (source == null) -1 else doors[link.selectedItemPosition]
            val ceiling = height.cm(150.0,650.0,"层高")
            require(ceiling > scan.cameraHeight*scale) { "校正后镜头高度超过层高" }
            val old = scan.ceiling
            scan.ceiling = ceiling
            try { scan.place(scale,source,matching) } catch (e: IllegalArgumentException) {
                scan.ceiling = old
                throw e
            }
            busy = true
            controls()
            Thread {
                val saved = runCatching { store.save(project,roomId,roomName,scan,scale,source,matching) }
                runOnUiThread {
                    busy = false
                    if (isDestroyed) { draft.deleteRecursively(); return@runOnUiThread }
                    saved.onSuccess { message("已保存 "+roomName+"，点「首页看 3D」预览"); finish() }
                        .onFailure { message(it.message ?: "保存失败，请重试"); controls() }
                }
            }.start()
        }
    }
}
