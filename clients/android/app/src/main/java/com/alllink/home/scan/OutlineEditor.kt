package com.alllink.home.scan

import android.content.Context
import android.graphics.*
import android.view.MotionEvent
import android.view.View
import kotlin.math.*

/** Fixed mapping during a drag. Measure and validate in the original camera frame. */
@android.annotation.SuppressLint("ViewConstructor") // Programmatic only, requires a measured room.
internal class OutlineEditor(context: Context, original: List<XZ>) : View(context) {
    private val path = Path()
    private val start = original.toList()
    private val left = start.minOf { it.x }
    private val right = start.maxOf { it.x }
    private val top = start.minOf { it.z }
    private val bottom = start.maxOf { it.z }
    private val center = XZ((left+right)/2,(top+bottom)/2)
    private val scale get() = min(width*.74/(right-left),height*.74/(bottom-top))
    private fun onScreen(p: XZ) = PointF((width/2+(p.x-center.x)*scale).toFloat(),
        (height/2+(p.z-center.z)*scale).toFloat())
    private val pen = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = context.dp(12).toFloat()
        textAlign = Paint.Align.CENTER
        typeface = Typeface.DEFAULT_BOLD
        strokeWidth = context.dp(2).toFloat()
        strokeJoin = Paint.Join.ROUND
    }
    private var held = -1
    private var down = origin
    private var anchor = origin
    var points = start
        private set
    init {
        background = context.rounded(0xffe9f1ef.toInt())
        contentDescription = "拖动绿色角点，调整墙长。中央黑点代表镜头。"
    }

    fun restore() { points = start; invalidate() }
    fun align() {
        try { points = squareWalls(points); invalidate() }
        catch (e: IllegalArgumentException) { context.message(e.message ?: "请手动调整") }
    }

    override fun onDraw(canvas: Canvas) {
        val vertices = points.map(::onScreen)
        path.rewind()
        vertices.forEachIndexed { i,p -> if (i == 0) path.moveTo(p.x,p.y) else path.lineTo(p.x,p.y) }
        path.close()
        pen.style = Paint.Style.FILL
        pen.color = Color.WHITE
        canvas.drawPath(path,pen)
        pen.style = Paint.Style.STROKE
        pen.color = TEAL
        canvas.drawPath(path,pen)
        pen.style = Paint.Style.FILL
        pen.color = INK
        val camera = onScreen(origin)
        canvas.drawCircle(camera.x,camera.y,context.dp(4).toFloat(),pen)
        vertices.forEachIndexed { i,p ->
            val j = (i+1)%vertices.size
            val q = vertices[j]
            pen.color = if (held == i) INK else TEAL
            canvas.drawCircle(p.x,p.y,context.dp(if (held == i) 10 else 7).toFloat(),pen)
            if (hypot(p.x-q.x,p.y-q.y) > context.dp(54)) {
                val x = (p.x+q.x)/2
                val y = (p.y+q.y)/2
                val label = (points[i]-points[j]).length.m()+" m"
                val w = pen.measureText(label)/2+context.dp(3)
                pen.color = Color.WHITE
                canvas.drawRoundRect(x-w,y-context.dp(10),x+w,y+context.dp(10),8f,8f,pen)
                pen.color = INK
                canvas.drawText(label,x,y+context.dp(4),pen)
            }
        }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        val touch = XZ(event.x.toDouble(), event.y.toDouble())
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                fun distance(i: Int) = onScreen(points[i]).let { hypot(it.x-event.x,it.y-event.y) }
                val index = points.indices.minByOrNull(::distance) ?: return false
                if (distance(index) > context.dp(30)) return false
                parent.requestDisallowInterceptTouchEvent(true)
                down = touch
                held = index
                anchor = points[index]
            }
            MotionEvent.ACTION_MOVE -> if (held >= 0 && event.pointerCount == 1) {
                val moved = anchor+(touch-down)*(1/scale)
                val pixel = onScreen(moved)
                val inset = context.dp(10)
                if (pixel.x in inset.toFloat()..(width-inset).toFloat() &&
                    pixel.y in inset.toFloat()..(height-inset).toFloat()) {
                    points = points.toMutableList().also { it[held] = moved }
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                held = -1
                parent.requestDisallowInterceptTouchEvent(false)
                if (event.actionMasked == MotionEvent.ACTION_UP) performClick()
            }
        }
        invalidate()
        return true
    }
    override fun performClick(): Boolean { super.performClick(); return true }
}
