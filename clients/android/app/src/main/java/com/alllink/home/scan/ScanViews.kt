package com.alllink.home.scan

import android.app.Activity
import android.content.Context
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.text.InputType
import android.view.*
import android.widget.*
import java.util.Locale
import kotlin.math.*

internal const val INK = 0xff172933.toInt()
internal const val MUTED = 0xff57676d.toInt()
internal const val TEAL = 0xff006d62.toInt()
internal const val MINT = 0xff62f1cc.toInt()
internal const val DARK = 0xff10202a.toInt()
internal const val SLATE = 0xff243843.toInt()
internal const val PAPER = 0xfff6f5f1.toInt()
internal fun Context.dp(value: Int) = (resources.displayMetrics.density*value+.5f).toInt()
internal fun Double.m() = String.format(Locale.US,"%.2f",this)
internal fun Context.rounded(fill: Int, radius: Int = 16) = GradientDrawable().apply {
    setColor(fill)
    cornerRadius = dp(radius).toFloat()
}
internal fun Context.label(value: String, size: Int = 14, color: Int = INK, bold: Boolean = false) = TextView(this).apply {
    text = value
    setTextColor(color)
    textSize = size.toFloat()
    if (bold) typeface = Typeface.DEFAULT_BOLD
    includeFontPadding = false
    setLineSpacing(dp(2).toFloat(),1f)
    gravity = Gravity.CENTER_VERTICAL
}
internal fun Context.action(title: String, fill: Int = TEAL, fg: Int = Color.WHITE,
                            click: () -> Unit) = Button(this).apply {
    text = title
    isAllCaps = false
    textSize = 15f
    setTextColor(fg)
    typeface = Typeface.DEFAULT_BOLD
    minWidth = 0
    minimumWidth = 0
    minHeight = dp(46)
    setPadding(dp(6),dp(8),dp(6),dp(8))
    background = RippleDrawable(ColorStateList.valueOf(0x336baea6),rounded(fill,14),null)
    setOnClickListener { click() }
}
internal fun Context.column() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
internal fun Context.row() = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL }
internal fun LinearLayout.stack(view: View, top: Int = 0, height: Int = -2, weight: Float = 0f) {
    addView(view,LinearLayout.LayoutParams(-1,if(height>0) context.dp(height) else height,weight)
        .apply { topMargin = context.dp(top) })
}
internal fun LinearLayout.cell(view: View, weight: Float = 1f, margin: Int = 6) {
    addView(view,LinearLayout.LayoutParams(0,-2,weight).apply { if(childCount > 0) marginStart = context.dp(margin) })
}
internal fun Context.field(initial: String, numeric: Boolean = true) = EditText(this).apply {
    if (numeric) inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL
    setText(initial)
    setTextColor(INK)
    textSize = 16f
    isSingleLine = true
    setSelectAllOnFocus(true)
}
internal fun EditText.cm(min: Double, max: Double, title: String): Double {
    val value = text.toString().trim().replace(',','.').toDoubleOrNull()
    require(value != null && value in min..max) { title+"应为 "+min.toInt()+" 至 "+max.toInt()+" 厘米" }
    return value/100.0
}
internal fun Context.choices(options: List<String>) = Spinner(this).apply {
    adapter = ArrayAdapter(context,android.R.layout.simple_spinner_dropdown_item,options)
    minimumHeight = dp(44)
}
internal fun Context.message(value: String) = Toast.makeText(this,value,Toast.LENGTH_LONG).show()
internal fun Context.form() = column().apply { setPadding(dp(22),dp(10),dp(22),dp(6)) }
internal fun Activity.formDialog(title: String, fields: View, ok: String, accept: () -> Unit) {
    val dialog = android.app.AlertDialog.Builder(this).setTitle(title)
        .setView(ScrollView(this).apply { addView(fields) })
        .setNegativeButton("取消",null).setPositiveButton(ok,null).create()
    dialog.show()
    dialog.getButton(-1).setOnClickListener {
        try {
            accept()
            dialog.dismiss()
        } catch (e: IllegalArgumentException) { message(e.message ?: "请核对输入") }
    }
}

internal class FloorSketch @JvmOverloads constructor(context: Context, private val dark: Boolean = false): View(context) {
    private val path = Path()
    var draft: SurveyGeometry? = null
    private var closed = false
    var aim: XZ? = null
    var rooms: List<List<XZ>> = emptyList()
    var openings: List<Pair<Wall,String>> = emptyList()
    // Sensor updates redraw only the bearing. Rebuild the outline and cuts
    // when a measurement changes, outside of the draw loop.
    fun refreshOutline(isClosed: Boolean) {
        val scan = draft ?: return
        closed = isClosed
        rooms = listOf(scan.corners)
        val walls = scan.walls
        openings = scan.openings.map {
            val wall = walls[it.wall]
            Wall(wall.point(it.start),wall.point(it.end)) to it.kind
        }
        invalidate()
    }
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
        textAlign = Paint.Align.CENTER
        textSize = context.dp(11).toFloat()
        typeface = Typeface.DEFAULT_BOLD
    }
    override fun onDraw(canvas: Canvas) {
        val scan = draft
        if (rooms.isEmpty()) return
        val size = resources.displayMetrics.density
        var left = if (scan == null) Double.POSITIVE_INFINITY else 0.0
        var top = left
        var right = -left
        var bottom = -top
        for (shape in rooms) for (point in shape) {
            left = min(left,point.x); right = max(right,point.x)
            top = min(top,point.z); bottom = max(bottom,point.z)
        }
        if (!left.isFinite()) return
        val scale = min((width-30*size)/max(right-left,1.2),(height-30*size)/max(bottom-top,1.2))
        fun x(p: XZ) = (width*.5 + (p.x-(left+right)*.5)*scale).toFloat()
        fun y(p: XZ) = (height*.5 + (p.z-(top+bottom)*.5)*scale).toFloat()
        val ink = if (dark) Color.WHITE else INK
        for (shape in rooms) {
            path.rewind()
            shape.forEachIndexed { i, p -> if(i==0) path.moveTo(x(p),y(p)) else path.lineTo(x(p),y(p)) }
            if (closed || scan == null) {
                path.close()
                paint.style = Paint.Style.FILL
                paint.color = if (dark) 0x3537d4b2 else 0xffe5f3ef.toInt()
                canvas.drawPath(path,paint)
            }
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = if (dark) 1.7f*size else 3f*size
            paint.color = ink
            canvas.drawPath(path,paint)
            paint.style = Paint.Style.FILL
            if (scan != null) {
                shape.forEachIndexed { i, p ->
                    paint.color = if (dark) MINT else TEAL
                    canvas.drawCircle(x(p),y(p),7*size,paint)
                    paint.color = if (dark) DARK else Color.WHITE
                    canvas.drawText((i+1).toString(),x(p),y(p)+3.7f*size,paint)
                }
                paint.color = if (dark) MINT else TEAL
                canvas.drawCircle(x(origin),y(origin),3*size,paint)
                aim?.let { d ->
                    paint.strokeWidth = 1.5f*size
                    canvas.drawLine(x(origin),y(origin),x(origin)+(d.x*size*19).toFloat(),
                        y(origin)+(d.z*size*19).toFloat(),paint)
                }
            }
        }
        for ((line,kind) in openings) {
            paint.strokeWidth = size*4
            paint.color = if (kind=="door") 0xffff9844.toInt() else 0xff23ade3.toInt()
            canvas.drawLine(x(line.a),y(line.a),x(line.b),y(line.b),paint)
        }
    }
}

internal class AimOverlay(context: Context): View(context) {
    var markers: List<Pair<XZ,Double>> = emptyList()
    var pose: Attitude? = null
    var cameraHeight = 0.0
    var focal = 0.0
    var canMark = false
    private val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeCap = Paint.Cap.ROUND }
    override fun onDraw(canvas: Canvas) {
        val unit = resources.displayMetrics.density
        val x = width/2f
        val y = height/2f
        val m = pose?.matrix
        if (m != null && focal > 0) {
            for ((point,h) in markers) {
                fun coord(i: Int) = m[i]*point.x - m[i+3]*point.z + m[i+6]*(h-cameraHeight)
                val depth = -coord(2)
                if (depth < .05) continue
                val px = x+(coord(0)*focal/depth).toFloat()
                val py = y-(coord(1)*focal/depth).toFloat()
                p.color = DARK
                canvas.drawCircle(px,py,7*unit,p)
                p.color = MINT
                canvas.drawCircle(px,py,5*unit,p)
            }
        }
        p.style = Paint.Style.STROKE
        p.strokeWidth = 4*unit
        p.color = 0x9a10202a.toInt()
        canvas.drawCircle(x,y,15*unit,p)
        p.strokeWidth = 2*unit
        p.color = if (canMark) MINT else Color.WHITE
        canvas.drawCircle(x,y,15*unit,p)
        p.style = Paint.Style.FILL
        canvas.drawCircle(x,y,3*unit,p)
    }
}
