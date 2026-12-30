package dev.liquidglass.core

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Shader
import android.os.SystemClock
import android.util.AttributeSet
import android.view.View
import android.view.ViewGroup
import android.view.ViewParent
import android.view.ViewTreeObserver
import android.widget.FrameLayout
import java.lang.ref.WeakReference
import java.util.WeakHashMap
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Provides BOTH sharp and smoothly gamma-weighted Gaussian-blurred backdrop shaders to descendant
 * and window-overlay Liquid Glass views — matching `engine.ts`'s dual-texture architecture
 * (`uBack` + `uFrostPic`) with ping-pong double buffering so RenderThread never reads a bitmap
 * being overwritten mid-frame.
 */
class GlassBackdropLayout @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : FrameLayout(context, attrs, defStyleAttr) {

    var captureScale: Float = 0.5f

    /** Target frosted blur sigma in dp (matches `FROSTED.frost = 10` in `glass-surface.tsx`). */
    var frostBlurDp: Float = 10f
        set(value) {
            if (field != value) {
                field = value
                markBackdropDirty()
            }
        }

    private class CacheEntry(
        val sharpBmps: Array<Bitmap>,
        val sharpCanvases: Array<Canvas>,
        val frostBmps: Array<Bitmap>,
        val frostCanvases: Array<Canvas>,
        val originY: Int,
        val regionH: Int,
        var activeSlot: Int = 0,
        var dirty: Boolean = true,
        var frostDirty: Boolean = true,
        var lastCaptureNs: Long = 0L,
        var lastBlurDark: Boolean = false,
        var generation: Long = 0L
    )

    private class RequesterShaders(
        val sharpBmps: Array<Bitmap>,
        val frostBmps: Array<Bitmap>,
        val sharpShaders: Array<BitmapShader>,
        val frostShaders: Array<BitmapShader>,
        val pairs: Array<BackdropPair>,
        val pairGens: LongArray,
        var topChild: View? = null,
        var topChildKnown: Boolean = false
    )

    private val entries = WeakHashMap<View, CacheEntry>()
    private val requesterShaders = WeakHashMap<View, RequesterShaders>()
    private var defaultEntry: CacheEntry? = null
    private val shaderMatrix = Matrix()
    private val frostMatrix = Matrix()
    private val tempLoc = IntArray(2)
    private val selfLoc = IntArray(2)
    private val srcRect = Rect()
    private val dstRect = Rect()
    private val filterPaint = Paint(Paint.FILTER_BITMAP_FLAG)
    private var isCapturing = false

    private var scratchPixels: IntArray = IntArray(0)
    private var rA: IntArray = IntArray(0)
    private var gA: IntArray = IntArray(0)
    private var bA: IntArray = IntArray(0)
    private var rB: IntArray = IntArray(0)
    private var gB: IntArray = IntArray(0)
    private var bB: IntArray = IntArray(0)

    private var lastScrollDirtyMs = 0L
    private var scrollSettleScheduled = false
    private val scrollSettleRunnable = Runnable {
        scrollSettleScheduled = false
        if (markFloatingEntriesDirty()) {
            invalidateFloatingChildren()
        }
    }

    private val scrollListener = ViewTreeObserver.OnScrollChangedListener {
        val now = SystemClock.uptimeMillis()
        if (now - lastScrollDirtyMs >= 16L) {
            lastScrollDirtyMs = now
            if (markFloatingEntriesDirty()) {
                invalidateFloatingChildren()
            }
        }
        if (!scrollSettleScheduled && hasFloatingEntries()) {
            scrollSettleScheduled = true
            postDelayed(scrollSettleRunnable, 90L)
        }
    }

    private val themeListener: () -> Unit = {
        markBackdropDirty()
        invalidate()
    }

    fun markBackdropDirty() {
        defaultEntry?.let { it.dirty = true; it.frostDirty = true }
        for (entry in entries.values) {
            entry.dirty = true
            entry.frostDirty = true
        }
    }

    /**
     * Marks entries dirty for views that sit *above* scrollable content (overlays + top-level
     * floating siblings like `GlassTabBar`), without redundantly re-blurring a static background
     * layer (child 0) when a nested `ScrollView` scrolls.
     * Returns `true` if any entry was actually dirtied.
     */
    private fun markFloatingEntriesDirty(): Boolean {
        var dirtied = false
        defaultEntry?.let {
            it.dirty = true
            it.frostDirty = true
            dirtied = true
        }
        val staticBg = childCount > 0 && getChildAt(0).let { it !is ViewGroup && it.scrollX == 0 && it.scrollY == 0 }
        for ((key, entry) in entries) {
            val idx = indexOfChild(key)
            if (!staticBg || idx > 1 || idx < 0) {
                entry.dirty = true
                entry.frostDirty = true
                dirtied = true
            }
        }
        return dirtied
    }

    private fun hasFloatingEntries(): Boolean {
        if (defaultEntry != null) return true
        val staticBg = childCount > 0 && getChildAt(0).let { it !is ViewGroup && it.scrollX == 0 && it.scrollY == 0 }
        for (key in entries.keys) {
            val idx = indexOfChild(key)
            if (!staticBg || idx > 1 || idx < 0) return true
        }
        return false
    }

    private fun invalidateFloatingChildren() {
        for (key in entries.keys) {
            val idx = indexOfChild(key)
            if (idx > 1) {
                key.invalidate()
            }
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        GlassConfig.addThemeListener(themeListener)
        viewTreeObserver.addOnScrollChangedListener(scrollListener)
    }

    override fun onDetachedFromWindow() {
        removeCallbacks(scrollSettleRunnable)
        scrollSettleScheduled = false
        GlassConfig.removeThemeListener(themeListener)
        if (viewTreeObserver.isAlive) {
            viewTreeObserver.removeOnScrollChangedListener(scrollListener)
        }
        releaseAll()
        super.onDetachedFromWindow()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        if (w <= 0 || h <= 0) releaseAll() else markBackdropDirty()
    }

    override fun onScrollChanged(l: Int, t: Int, oldl: Int, oldt: Int) {
        super.onScrollChanged(l, t, oldl, oldt)
        markBackdropDirty()
    }

    private fun topChildFor(target: View?): View? {
        if (target == null) return null
        var cur: View? = target
        while (cur != null) {
            val p = cur.parent
            if (p === this) return cur
            cur = if (p is View) p else null
        }
        return null
    }

    data class BackdropPair(
        val sharp: BitmapShader,
        val frost: BitmapShader,
        val isFullScreen: Boolean = true,
        val generation: Long = 0L
    )

    /**
     * Returns both sharp and silky gamma-blurred backdrop shaders mapped into [requester]'s local
     * space. Each top-level child branch ping-pongs between double-buffered bitmaps so RenderThread
     * never reads pixels being overwritten mid-frame, and each requester keeps its own 2-slot
     * [BitmapShader] instances so [BitmapShader.setLocalMatrix] never collides across sibling views
     * and ping-pong swaps never allocate shaders.
     */
    fun getBackdropPairFor(requester: View, forceRefresh: Boolean = false): BackdropPair? {
        if (isCapturing || width <= 0 || height <= 0) return null
        val density = resources.displayMetrics.density
        val scale = captureScale.coerceIn(0.25f, 0.75f)
        val fScale = (0.55f / density).coerceIn(0.125f, 0.25f)

        val existingReq = requesterShaders[requester]
        val topChild = if (existingReq != null && existingReq.topChildKnown &&
            (existingReq.topChild == null || existingReq.topChild?.parent === this)
        ) {
            existingReq.topChild
        } else {
            topChildFor(requester).also {
                if (existingReq != null) {
                    existingReq.topChild = it
                    existingReq.topChildKnown = true
                }
            }
        }

        // Band-clipped capture for localized floating branches (e.g. GlassTabBar)
        var originY = 0
        var regionH = height
        if (topChild != null && topChild.height > 0) {
            val marginPx = (96f * density).roundToInt()
            val bandTop = (topChild.top - marginPx).coerceAtLeast(0)
            val bandBottom = (topChild.bottom + marginPx).coerceAtMost(height)
            val bandH = bandBottom - bandTop
            if (bandH in 1 until (height * 0.65f).toInt()) {
                originY = bandTop
                regionH = bandH
            }
        }

        val bw = maxOf(1, (width * scale).roundToInt())
        val bh = maxOf(1, (regionH * scale).roundToInt())
        val fw = maxOf(1, (width * fScale).roundToInt())
        val fh = maxOf(1, (regionH * fScale).roundToInt())

        val entry = ensureEntry(topChild, bw, bh, fw, fh, originY, regionH)
        val nowNs = System.nanoTime()
        val isDark = GlassConfig.palette.isDark
        val shouldCapture = entry.dirty || (forceRefresh && (nowNs - entry.lastCaptureNs >= 10_000_000L))

        if (shouldCapture) {
            // Ping-pong to the off-duty buffer so any in-flight RenderThread display list keeps its pixels intact.
            val nextSlot = (entry.activeSlot + 1) and 1
            val sharpBmp = entry.sharpBmps[nextSlot]
            val sharpCanvas = entry.sharpCanvases[nextSlot]
            sharpBmp.eraseColor(GlassConfig.palette.surface)
            val saveCount = sharpCanvas.save()
            sharpCanvas.scale(bw / width.toFloat(), bh / regionH.toFloat())
            if (originY != 0) sharpCanvas.translate(0f, -originY.toFloat())
            isCapturing = true
            try {
                background?.draw(sharpCanvas)
                val limitIdx = if (topChild == null) childCount else indexOfChild(topChild).let { if (it < 0) childCount else it }
                for (i in 0 until limitIdx) {
                    val child = getChildAt(i)
                    if (child.visibility == View.VISIBLE && child !== topChild) {
                        val cSave = sharpCanvas.save()
                        sharpCanvas.translate(child.left.toFloat(), child.top.toFloat())
                        val cm = child.matrix
                        if (!cm.isIdentity) sharpCanvas.concat(cm)
                        if (child.scrollX != 0 || child.scrollY != 0) {
                            sharpCanvas.clipRect(0f, 0f, child.width.toFloat(), child.height.toFloat())
                            sharpCanvas.translate(-child.scrollX.toFloat(), -child.scrollY.toFloat())
                        }
                        child.draw(sharpCanvas)
                        sharpCanvas.restoreToCount(cSave)
                    }
                }
            } finally {
                isCapturing = false
                sharpCanvas.restoreToCount(saveCount)
            }
            entry.activeSlot = nextSlot
            entry.dirty = false
            entry.frostDirty = true
            entry.lastCaptureNs = nowNs
            entry.generation++
        }

        val slot = entry.activeSlot
        val activeSharp = entry.sharpBmps[slot]
        val activeFrost = entry.frostBmps[slot]

        if (entry.frostDirty || entry.lastBlurDark != isDark) {
            val fc = entry.frostCanvases[slot]
            srcRect.set(0, 0, activeSharp.width, activeSharp.height)
            dstRect.set(0, 0, fw, fh)
            fc.drawBitmap(activeSharp, srcRect, dstRect, filterPaint)
            // Density-calibrated 3-pass separable box blur matching `FROSTED.frost = 10` CSS px:
            // variance = passes * ((2R+1)^2 - 1) / 12  =>  (2R+1)^2 = 4 * sigmaSmall^2 + 1
            val sigmaSmall = (frostBlurDp * density * fScale).coerceAtLeast(0.5f)
            val radius = ((sqrt((4.0 * sigmaSmall * sigmaSmall + 1.0)) - 1.0) * 0.5).roundToInt().coerceIn(1, 14)
            fastGammaBoxBlur(activeFrost, radius = radius, passes = 3, isDark = isDark)
            entry.frostDirty = false
            entry.lastBlurDark = isDark
            entry.generation++
        }

        val shaders = ensureRequesterShaders(requester, entry, topChild)

        getLocationInWindow(selfLoc)
        requester.getLocationInWindow(tempLoc)
        val dx = (selfLoc[0] - tempLoc[0]).toFloat()
        val dy = (selfLoc[1] - tempLoc[1]).toFloat()

        shaderMatrix.reset()
        shaderMatrix.setScale(width.toFloat() / bw.toFloat(), regionH.toFloat() / bh.toFloat())
        shaderMatrix.postTranslate(dx, dy + originY.toFloat())
        shaders.sharpShaders[slot].setLocalMatrix(shaderMatrix)

        frostMatrix.reset()
        frostMatrix.setScale(width.toFloat() / fw.toFloat(), regionH.toFloat() / fh.toFloat())
        frostMatrix.postTranslate(dx, dy + originY.toFloat())
        shaders.frostShaders[slot].setLocalMatrix(frostMatrix)

        if (shaders.pairGens[slot] != entry.generation) {
            shaders.pairGens[slot] = entry.generation
            shaders.pairs[slot] = BackdropPair(
                shaders.sharpShaders[slot],
                shaders.frostShaders[slot],
                isFullScreen = true,
                generation = entry.generation
            )
        }
        return shaders.pairs[slot]
    }

    /** Convenience wrapper for callers that only need the sharp texture. */
    fun getBackdropShaderFor(requester: View, forceRefresh: Boolean = false): BitmapShader? =
        getBackdropPairFor(requester, forceRefresh)?.sharp

    /**
     * Separable O(W*H) 3-pass box blur approximating a true Gaussian sigma with:
     * - Exact `FROSTED` gamma weighting (`gamma = 1.4` light / `0.8` dark per `glass-surface.tsx`)
     * - 12-bit intermediate precision (`0..4095`) and half-up rounding `(sum + div/2) / div`
     *   eliminating multi-pass integer truncation darkening.
     */
    private fun fastGammaBoxBlur(bmp: Bitmap, radius: Int, passes: Int, isDark: Boolean) {
        val w = bmp.width
        val h = bmp.height
        val count = w * h
        if (w <= 2 || h <= 2 || radius <= 0) return

        if (scratchPixels.size < count) {
            scratchPixels = IntArray(count)
            rA = IntArray(count); gA = IntArray(count); bA = IntArray(count)
            rB = IntArray(count); gB = IntArray(count); bB = IntArray(count)
        }
        val pixels = scratchPixels
        bmp.getPixels(pixels, 0, w, 0, 0, w, h)

        val toLut = if (isDark) DARK_TO_GAMMA else LIGHT_TO_GAMMA
        val fromLut = if (isDark) DARK_FROM_GAMMA else LIGHT_FROM_GAMMA

        for (i in 0 until count) {
            val c = pixels[i]
            rA[i] = toLut[(c shr 16) and 0xFF]
            gA[i] = toLut[(c shr 8) and 0xFF]
            bA[i] = toLut[c and 0xFF]
        }

        val div = radius * 2 + 1
        val halfDiv = div ushr 1
        val invMul = ((1L shl 24) + div - 1L) / div
        val wm1 = w - 1
        val hm1 = h - 1
        val branchlessH = w > radius * 2 + 2
        val branchlessV = h > radius * 2 + 2

        repeat(passes) {
            // Horizontal pass: A -> B
            if (branchlessH) {
                val rEnd = radius
                val midEnd = wm1 - radius
                for (y in 0 until h) {
                    val rowOff = y * w
                    var rSum = rA[rowOff] * (radius + 1)
                    var gSum = gA[rowOff] * (radius + 1)
                    var bSum = bA[rowOff] * (radius + 1)
                    for (i in 1..radius) {
                        val idx = rowOff + i
                        rSum += rA[idx]; gSum += gA[idx]; bSum += bA[idx]
                    }
                    val firstR = rA[rowOff]; val firstG = gA[rowOff]; val firstB = bA[rowOff]
                    for (x in 0..rEnd) {
                        val dstIdx = rowOff + x
                        rB[dstIdx] = (((rSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        gB[dstIdx] = (((gSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        bB[dstIdx] = (((bSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        val inIdx = rowOff + x + radius + 1
                        rSum += rA[inIdx] - firstR
                        gSum += gA[inIdx] - firstG
                        bSum += bA[inIdx] - firstB
                    }
                    for (x in (rEnd + 1) until midEnd) {
                        val dstIdx = rowOff + x
                        rB[dstIdx] = (((rSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        gB[dstIdx] = (((gSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        bB[dstIdx] = (((bSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        val outIdx = dstIdx - radius
                        val inIdx = dstIdx + radius + 1
                        rSum += rA[inIdx] - rA[outIdx]
                        gSum += gA[inIdx] - gA[outIdx]
                        bSum += bA[inIdx] - bA[outIdx]
                    }
                    val lastIdx = rowOff + wm1
                    val lastR = rA[lastIdx]; val lastG = gA[lastIdx]; val lastB = bA[lastIdx]
                    for (x in midEnd until w) {
                        val dstIdx = rowOff + x
                        rB[dstIdx] = (((rSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        gB[dstIdx] = (((gSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        bB[dstIdx] = (((bSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        val outIdx = dstIdx - radius
                        rSum += lastR - rA[outIdx]
                        gSum += lastG - gA[outIdx]
                        bSum += lastB - bA[outIdx]
                    }
                }
            } else {
                for (y in 0 until h) {
                    val rowOff = y * w
                    var rSum = 0; var gSum = 0; var bSum = 0
                    for (i in -radius..radius) {
                        val idx = rowOff + i.coerceIn(0, wm1)
                        rSum += rA[idx]; gSum += gA[idx]; bSum += bA[idx]
                    }
                    for (x in 0 until w) {
                        val dstIdx = rowOff + x
                        rB[dstIdx] = (((rSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        gB[dstIdx] = (((gSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        bB[dstIdx] = (((bSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        val outIdx = rowOff + (x - radius).coerceIn(0, wm1)
                        val inIdx = rowOff + (x + radius + 1).coerceIn(0, wm1)
                        rSum += rA[inIdx] - rA[outIdx]
                        gSum += gA[inIdx] - gA[outIdx]
                        bSum += bA[inIdx] - bA[outIdx]
                    }
                }
            }
            // Vertical pass: B -> A
            if (branchlessV) {
                val rEnd = radius
                val midEnd = hm1 - radius
                val radW = radius * w
                val rad1W = (radius + 1) * w
                val lastRowOff = hm1 * w
                for (x in 0 until w) {
                    val firstR = rB[x]; val firstG = gB[x]; val firstB = bB[x]
                    var rSum = firstR * (radius + 1)
                    var gSum = firstG * (radius + 1)
                    var bSum = firstB * (radius + 1)
                    var idx = x + w
                    for (i in 1..radius) {
                        rSum += rB[idx]; gSum += gB[idx]; bSum += bB[idx]
                        idx += w
                    }
                    var dstIdx = x
                    var inIdx = x + rad1W
                    for (y in 0..rEnd) {
                        rA[dstIdx] = (((rSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        gA[dstIdx] = (((gSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        bA[dstIdx] = (((bSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        rSum += rB[inIdx] - firstR
                        gSum += gB[inIdx] - firstG
                        bSum += bB[inIdx] - firstB
                        dstIdx += w
                        inIdx += w
                    }
                    var outIdx = dstIdx - radW
                    for (y in (rEnd + 1) until midEnd) {
                        rA[dstIdx] = (((rSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        gA[dstIdx] = (((gSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        bA[dstIdx] = (((bSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        rSum += rB[inIdx] - rB[outIdx]
                        gSum += gB[inIdx] - gB[outIdx]
                        bSum += bB[inIdx] - bB[outIdx]
                        dstIdx += w
                        inIdx += w
                        outIdx += w
                    }
                    val lastIdx = lastRowOff + x
                    val lastR = rB[lastIdx]; val lastG = gB[lastIdx]; val lastB = bB[lastIdx]
                    for (y in midEnd until h) {
                        rA[dstIdx] = (((rSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        gA[dstIdx] = (((gSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        bA[dstIdx] = (((bSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        rSum += lastR - rB[outIdx]
                        gSum += lastG - gB[outIdx]
                        bSum += lastB - bB[outIdx]
                        dstIdx += w
                        outIdx += w
                    }
                }
            } else {
                for (x in 0 until w) {
                    var rSum = 0; var gSum = 0; var bSum = 0
                    for (i in -radius..radius) {
                        val idx = i.coerceIn(0, hm1) * w + x
                        rSum += rB[idx]; gSum += gB[idx]; bSum += bB[idx]
                    }
                    for (y in 0 until h) {
                        val dstIdx = y * w + x
                        rA[dstIdx] = (((rSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        gA[dstIdx] = (((gSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        bA[dstIdx] = (((bSum + halfDiv).toLong() * invMul) ushr 24).toInt()
                        val outIdx = (y - radius).coerceIn(0, hm1) * w + x
                        val inIdx = (y + radius + 1).coerceIn(0, hm1) * w + x
                        rSum += rB[inIdx] - rB[outIdx]
                        gSum += gB[inIdx] - gB[outIdx]
                        bSum += bB[inIdx] - bB[outIdx]
                    }
                }
            }
        }

        for (i in 0 until count) {
            val r = fromLut[rA[i].coerceIn(0, 4095)]
            val g = fromLut[gA[i].coerceIn(0, 4095)]
            val b = fromLut[bA[i].coerceIn(0, 4095)]
            pixels[i] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
        }
        bmp.setPixels(pixels, 0, w, 0, 0, w, h)
    }

    /** Captures a fresh snapshot of this layout for `GlassSweep`. */
    fun captureFullSnapshot(scaleFactor: Float = 0.5f): Bitmap? {
        if (isCapturing || width <= 0 || height <= 0) return null
        val s = scaleFactor.coerceIn(0.25f, 1f)
        val bmp = Bitmap.createBitmap(
            maxOf(1, (width * s).toInt()),
            maxOf(1, (height * s).toInt()),
            Bitmap.Config.ARGB_8888
        )
        val c = Canvas(bmp)
        c.scale(s, s)
        isCapturing = true
        try {
            draw(c)
        } finally {
            isCapturing = false
        }
        return bmp
    }

    private fun ensureRequesterShaders(
        requester: View,
        entry: CacheEntry,
        topChild: View?
    ): RequesterShaders {
        val existing = requesterShaders[requester]
        if (existing != null && existing.sharpBmps === entry.sharpBmps && existing.frostBmps === entry.frostBmps) {
            existing.topChild = topChild
            existing.topChildKnown = true
            return existing
        }
        val sharp0 = BitmapShader(entry.sharpBmps[0], Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
        val sharp1 = BitmapShader(entry.sharpBmps[1], Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
        val frost0 = BitmapShader(entry.frostBmps[0], Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
        val frost1 = BitmapShader(entry.frostBmps[1], Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
        val created = RequesterShaders(
            sharpBmps = entry.sharpBmps,
            frostBmps = entry.frostBmps,
            sharpShaders = arrayOf(sharp0, sharp1),
            frostShaders = arrayOf(frost0, frost1),
            pairs = arrayOf(
                BackdropPair(sharp0, frost0, isFullScreen = true, generation = -1L),
                BackdropPair(sharp1, frost1, isFullScreen = true, generation = -1L)
            ),
            pairGens = longArrayOf(-1L, -1L),
            topChild = topChild,
            topChildKnown = true
        )
        requesterShaders[requester] = created
        return created
    }

    private fun ensureEntry(
        key: View?,
        bw: Int,
        bh: Int,
        fw: Int,
        fh: Int,
        originY: Int,
        regionH: Int
    ): CacheEntry {
        val existing = if (key == null) defaultEntry else entries[key]
        if (existing != null &&
            existing.originY == originY && existing.regionH == regionH &&
            !existing.sharpBmps[0].isRecycled && !existing.sharpBmps[1].isRecycled &&
            existing.sharpBmps[0].width == bw && existing.sharpBmps[0].height == bh &&
            !existing.frostBmps[0].isRecycled && !existing.frostBmps[1].isRecycled &&
            existing.frostBmps[0].width == fw && existing.frostBmps[0].height == fh
        ) {
            return existing
        }
        val sharp0 = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888)
        val sharp1 = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888)
        val frost0 = Bitmap.createBitmap(fw, fh, Bitmap.Config.ARGB_8888)
        val frost1 = Bitmap.createBitmap(fw, fh, Bitmap.Config.ARGB_8888)
        val created = CacheEntry(
            sharpBmps = arrayOf(sharp0, sharp1),
            sharpCanvases = arrayOf(Canvas(sharp0), Canvas(sharp1)),
            frostBmps = arrayOf(frost0, frost1),
            frostCanvases = arrayOf(Canvas(frost0), Canvas(frost1)),
            originY = originY,
            regionH = regionH,
            activeSlot = 0,
            dirty = true,
            frostDirty = true
        )
        if (key == null) defaultEntry = created else entries[key] = created
        return created
    }

    private fun releaseAll() {
        defaultEntry = null
        entries.clear()
        requesterShaders.clear()
        lookupCache.clear()
    }

    companion object {
        // Precomputed gamma LUTs matching `FROSTED.light.gamma = 1.4` and `FROSTED.dark.gamma = 0.8`.
        private val LIGHT_TO_GAMMA = IntArray(256) { i ->
            ((i / 255.0).pow(1.4) * 4095.0 + 0.5).toInt().coerceIn(0, 4095)
        }
        private val LIGHT_FROM_GAMMA = IntArray(4096) { j ->
            ((j / 4095.0).pow(1.0 / 1.4) * 255.0 + 0.5).toInt().coerceIn(0, 255)
        }
        private val DARK_TO_GAMMA = IntArray(256) { i ->
            ((i / 255.0).pow(0.8) * 4095.0 + 0.5).toInt().coerceIn(0, 4095)
        }
        private val DARK_FROM_GAMMA = IntArray(4096) { j ->
            ((j / 4095.0).pow(1.0 / 0.8) * 255.0 + 0.5).toInt().coerceIn(0, 255)
        }

        private class CachedLookup(
            val parentRef: WeakReference<ViewParent>,
            val rootRef: WeakReference<View>,
            val backdropRef: WeakReference<GlassBackdropLayout>
        )

        private val lookupCache = WeakHashMap<View, CachedLookup>()

        /**
         * Finds the nearest ancestor [GlassBackdropLayout], or falls back to searching the window's
         * `rootView` so window-level overlays (`GlassDialogOverlay`, `GlassToaster`, `GlassPopupOverlay`)
         * and their child glass controls get full AGSL frosted backdrops instead of Canvas2D fallback.
         * Cached in O(1) per attached view while its parent/root remain unchanged.
         */
        fun findNearest(view: View): GlassBackdropLayout? {
            if (view.isAttachedToWindow) {
                val root = view.rootView
                val cached = lookupCache[view]
                if (cached != null &&
                    cached.parentRef.get() === view.parent &&
                    cached.rootRef.get() === root
                ) {
                    val b = cached.backdropRef.get()
                    if (b != null && b.isAttachedToWindow && b.rootView === root) {
                        return b
                    }
                }
            }
            var found: GlassBackdropLayout? = null
            var p = view.parent
            while (p is ViewGroup) {
                if (p is GlassBackdropLayout) {
                    found = p
                    break
                }
                p = p.parent
            }
            if (found == null) {
                val root = view.rootView as? ViewGroup ?: return null
                found = findInTree(root)
            }
            if (found != null && view.isAttachedToWindow) {
                lookupCache[view] = CachedLookup(
                    WeakReference(view.parent),
                    WeakReference(view.rootView),
                    WeakReference(found)
                )
            }
            return found
        }

        private fun findInTree(vg: ViewGroup): GlassBackdropLayout? {
            if (vg is GlassBackdropLayout) return vg
            for (i in 0 until vg.childCount) {
                val child = vg.getChildAt(i)
                if (child is GlassBackdropLayout) return child
                if (child is ViewGroup) {
                    val found = findInTree(child)
                    if (found != null) return found
                }
            }
            return null
        }
    }
}
