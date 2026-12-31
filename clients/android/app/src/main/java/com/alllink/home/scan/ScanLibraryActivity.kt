package com.alllink.home.scan

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.view.*
import android.widget.*
import java.time.*
import java.time.format.DateTimeFormatter

/** Selection is native. Only the chosen floor plan is sent to the bundled viewer. */
class ScanLibraryActivity: Activity() {
    private val store by lazy { ScanStore(this) }
    private val preferences by lazy { getSharedPreferences("scan",MODE_PRIVATE) }
    private var selectedId: String? = null
    private var exporting = false
    private lateinit var list: LinearLayout

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        selectedId = state?.getString("selectedId")
        val body = column().apply { setPadding(dp(18),dp(10),dp(18),dp(16)) }
        body.stack(row().apply {
            cell(label("扫描我的家",25,INK,true),2.5f)
            cell(action("返回",Color.WHITE,TEAL) { finish() })
        })
        list = column()
        body.stack(ScrollView(this).apply { addView(list); isVerticalScrollBarEnabled = false },6,0,1f)
        setContentView(body)
    }

    override fun onSaveInstanceState(state: Bundle) {
        state.putString("selectedId",selectedId)
        super.onSaveInstanceState(state)
    }
    override fun onResume() {
        super.onResume()
        refresh()
    }

    private fun refresh() {
        list.removeAllViews()
        if (exporting) { list.stack(label("正在整理本机照片和户型…",16,TEAL),32); return }
        fun card(color: Int = Color.WHITE) = column().apply {
            setPadding(dp(17),dp(17),dp(17),dp(17))
            background = rounded(color,21)
        }
        list.stack(card(DARK).apply {
            stack(label("相机测绘   /   原地转动",14,MINT,true))
            stack(label("对准墙脚，画出房间",22,Color.WHITE,true),8)
            stack(label("先量镜头离地高度。站在能看清墙角的位置，保持镜头位置和高度不变，按顺序标出墙脚。闭合后可继续标门窗、家具和拍照。",14,0xffd5e5e5.toInt()),10)
            stack(action("开始扫描",MINT,DARK) { prepare(null,null) },16)
        },10)
        val projects = store.projects()
        list.stack(label("本机项目  ·  "+projects.size,18,INK,true),22)
        if (projects.isEmpty()) {
            list.stack(card().apply {
                stack(label("还没有保存的房间",16,INK,true))
                stack(label("保存后点「首页看 3D」，也可通过同一扇门拼接下一间。",14,MUTED),8)
            },10)
        }
        val date = DateTimeFormatter.ofPattern("MM-dd HH:mm").withZone(ZoneId.systemDefault())
        for (project in projects) {
            val rooms = project.rooms
            val doors = project.doors
            list.stack(card().apply {
                stack(label(project.title,18,INK,true))
                val stamp = date.format(Instant.parse(project.data.getString("updated")))
                stack(label(stamp+"    "+rooms.size+" 间  ·  "+project.photos.size+" 张照片",13,MUTED),4)
                stack(FloorSketch(this@ScanLibraryActivity).apply {
                    this.rooms = project.rooms.map { room -> room.records("walls").map { it.segment().a } }
                    openings = project.rooms.flatMap { room -> room.records("openings").map {
                        it.segment() to it.getString("kind")
                    } }
                    background = rounded(0xfff2f6f5.toInt())
                    contentDescription = "墙线预览，橙色门，蓝色窗"
                },12,145)
                val active = preferences.getString(HOME_PLAN,null) == project.id
                stack(action(if (active) "返回首页看 3D" else "首页看 3D",TEAL) {
                    preferences.edit().putString(HOME_PLAN,project.id).apply()
                    setResult(RESULT_OK)
                    finish()
                },12)
                stack(row().apply {
                    cell(action("导出 ZIP") { export(project) },1.45f)
                    if (doors.isNotEmpty() && rooms.size < 16)
                        cell(action("扫下一间",0xffe5f3ef.toInt(),TEAL) { connect(project,doors) },1.4f)
                    cell(action("删除",PAPER,0xffb13735.toInt()) { confirmDelete(project) },.85f)
                },12)
                if (doors.isEmpty()) stack(label("没有未连接的门。扫描时标记门可拼接相邻房间。",12,MUTED),9)
            },12)
        }
        list.stack(label("测量结果仅供参考，关键尺寸请复测。项目仅保存在本机，卸载会清除。导出的 ZIP 含家庭布局和现场照片，请妥善保管。",13,MUTED),16)
    }

    private fun connect(project: ScanProject, doors: List<Portal>) {
        AlertDialog.Builder(this).setTitle("通过哪扇门进入下一间？")
            .setItems(doors.map { it.label+"  ·  "+it.width.m()+" 米" }.toTypedArray()) { _,i ->
                prepare(project,doors[i])
            }.setNegativeButton("取消",null).show()
    }

    private fun prepare(project: ScanProject?, portal: Portal?) {
        val number = (project?.rooms?.size ?: 0) + 1
        val name = field("",false).apply { hint = "例如  客厅" }
        val camera = field(preferences.getString("lens","") ?: "").apply { hint = "实测后置镜头到地面，如 145" }
        val ceiling = field(preferences.getString("ceiling","270") ?: "270")
        val fields = form().apply {
            portal?.let { stack(label("本间闭合后，请先标出通往「"+it.label+"」的同一扇门。",14,TEAL,true),6) }
            stack(label("房间名称",14,MUTED),10); stack(name)
            stack(label("镜头离地高度（厘米）",14,MUTED),10); stack(camera)
            stack(label("层高（厘米，可稍后测量）",14,MUTED),10); stack(ceiling)
            stack(label("以镜头为转轴，避免绕着人走动。请保持同一站位直到本间保存完成，拍照时避开私人物品。",13,MUTED),10)
        }
        formDialog("准备第 "+number+" 间",fields,"打开相机") {
            val lens = camera.cm(40.0,220.0,"镜头高度")
            val high = ceiling.cm(150.0,650.0,"层高")
            require(high > lens) { "层高应大于镜头高度" }
            preferences.edit().putString("lens",camera.text.toString()).putString("ceiling",ceiling.text.toString()).apply()
            startActivity(Intent(this,RoomScanActivity::class.java)
                .putExtra("room",name.text.toString().trim().take(36).ifBlank { "房间 "+number })
                .putExtra("camera",lens).putExtra("ceiling",high)
                .putExtra("project",project?.id).putExtra("door",portal?.id))
        }
    }

    private fun export(project: ScanProject) {
        selectedId = project.id
        val save = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            type = "application/zip"
            addCategory(Intent.CATEGORY_OPENABLE)
            putExtra(Intent.EXTRA_TITLE,"AllLink-"+project.id.take(8)+".zip")
        }
        try { startActivityForResult(save,100) }
        catch (_: android.content.ActivityNotFoundException) { message("请先启用系统文件管理器") }
    }

    override fun onActivityResult(requestCode:Int,resultCode:Int,data:Intent?) {
        super.onActivityResult(requestCode,resultCode,data)
        val uri = data?.data ?: return
        if (requestCode != 100 || resultCode != RESULT_OK || uri.scheme != "content") return
        val id = selectedId ?: return
        selectedId = null
        exporting = true
        refresh()
        Thread {
            val result = runCatching {
                val project = store.project(id)
                val stream = contentResolver.openOutputStream(uri,"wt") ?: error("文件不可写")
                project.export(stream)
            }
            runOnUiThread {
                exporting = false
                if (!isDestroyed && !isFinishing) {
                    message(if (result.isSuccess) "已导出，可在 3D Studio 中选择 ZIP" else "导出失败，请检查空间并重试。原项目已保留。")
                    refresh()
                }
            }
        }.start()
    }

    private fun confirmDelete(project: ScanProject) {
        AlertDialog.Builder(this).setTitle("删除整个项目？")
            .setMessage(project.title+" 的本机房间数据和照片将被删除，已导出的文件会保留。")
            .setNegativeButton("取消",null).setPositiveButton("删除") { _,_ ->
                if (!project.folder.deleteRecursively()) message("部分数据无法删除")
                if (preferences.getString(HOME_PLAN,null) == project.id && !project.folder.exists()) {
                    preferences.edit().remove(HOME_PLAN).apply()
                }
                refresh()
            }.show()
    }
}
