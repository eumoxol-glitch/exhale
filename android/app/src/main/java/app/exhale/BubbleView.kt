package app.exhale

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.SweepGradient
import android.graphics.Typeface
import android.os.SystemClock
import android.view.View
import java.util.Locale
import kotlin.math.PI
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * The floating circle: puffs left against the session guide. Each puff: the circle bounces, a ripple
 * spreads out, the number slides to the new value. While held: shows the seconds of the draw.
 *
 * It draws one of three skins, picked by the theme id in the palette the page sends (see BubblePalette):
 * - "main" (Dark): a flat dark disc with a thin accent progress ring and a light outline;
 * - "candy" (Candy Gloss): an orange candy orb inside a chrome ring, the progress as a glossy arc;
 * - "aero" (Frutiger Aero): a glass drop whose liquid level drops one step per puff, under a fixed milky
 *   disc that carries the number (design: design/round2/today.html, liquidBubble()).
 * Only gradients, paths and text: it runs on a hardware layer (about 4x cheaper per frame than the old
 * software layer on the owner's phone). With Android's animations off it snaps instead of animating.
 */
class BubbleView(ctx: Context) : View(ctx) {

    /** Colours of the active theme. See BubblePalette. */
    private var pal: BubblePalette = BubblePalette.DEFAULT

    private val dp = resources.displayMetrics.density
    val circleR = 36f * dp
    val sizePx = (circleR * 2f * 1.5f).toInt()

    private var lim = 12
    private var left = 12
    private var shown: Int? = null

    private var from = 0
    private var to = 0
    private var rimFrom = 0f
    private var down = false
    private var animStart = 0L
    private var animating = false

    private var pressedNow = false
    private var holdStart = 0L

    private val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val num = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private val label = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
    }
    private val path = Path()
    private val oval = RectF()

    init {
        setLayerType(LAYER_TYPE_HARDWARE, null)
    }

    private fun motion(): Boolean = ValueAnimator.areAnimatorsEnabled()

    fun setCounts(newLeft: Int, limit: Int) {
        lim = limit.coerceAtLeast(1)
        val prev = shown
        if (prev == null || !motion()) {
            left = newLeft
            shown = newLeft
            animating = false
            invalidate()
            return
        }
        if (newLeft != prev) {
            rimFrom = currentRim()
            from = prev
            to = newLeft
            down = newLeft < prev
            left = newLeft
            shown = newLeft
            animStart = SystemClock.uptimeMillis()
            animating = true
            postInvalidateOnAnimation()
        } else {
            invalidate()
        }
    }

    fun setPalette(p: BubblePalette) {
        if (p == pal) return
        pal = p
        invalidate()
    }

    fun setPressedNow(p: Boolean) {
        pressedNow = p
        invalidate()
    }

    fun startHold() {
        holdStart = SystemClock.uptimeMillis()
        postInvalidateOnAnimation()
    }

    fun endHold() {
        holdStart = 0L
        invalidate()
    }

    private fun ease(t: Float): Float {
        val x = t.coerceIn(0f, 1f)
        return 1f - (1f - x) * (1f - x) * (1f - x)
    }

    private fun elapsed(): Float = (SystemClock.uptimeMillis() - animStart).toFloat()

    /** The rim (and the Aero liquid) eases from the old count to the new one over 400 to 450 ms. */
    private fun currentRim(): Float =
        if (animating) rimFrom + (to - rimFrom) * ease(elapsed() / 420f) else left.toFloat()

    // ---------------------------------------------------------------- shared
    private class St(val t: Float, val done: Boolean, val over: Boolean, val holding: Boolean, val frac: Float, val col: Int)

    private fun state(): St {
        val t = elapsed()
        if (animating && t >= 600f) animating = false
        val col = when {
            left <= 0 -> pal.alert
            left.toFloat() / lim <= 0.2f -> pal.accent
            else -> pal.calm
        }
        return St(t, left <= 0, left < 0, holdStart > 0L, (currentRim() / lim).coerceIn(0f, 1f), col)
    }

    /** Bounce after a puff (a damped spring), squash while pressed. Returns the scale for x and y. */
    private fun bounce(st: St): Pair<Float, Float> {
        var sx = 1f
        var sy = 1f
        if (animating && down && st.t < 600f) {
            val p = st.t / 600f
            val k = sin(p * PI * 3).toFloat() * (1f - p) * 0.08f
            sx = 1f + k
            sy = 1f - k * 0.8f
        }
        if (pressedNow) { sx *= 1.04f; sy *= 0.92f }
        return sx to sy
    }

    private fun ripple(c: Canvas, st: St, cx: Float, cy: Float, r: Float, color: Int) {
        if (animating && down && st.t < 550f) {
            val p = st.t / 550f
            ring.shader = null
            ring.color = color
            ring.alpha = ((1f - p) * 170f).toInt()
            ring.strokeWidth = (4f * (1f - p) + 1f) * dp
            c.drawCircle(cx, cy, r * (1f + 0.4f * ease(p)), ring)
        }
    }

    /** "9" / "done" / "+2", or the seconds while held; the number slides up after a puff, down after an undo. */
    private fun texts(c: Canvas, st: St, cx: Float, cy: Float, r: Float, numCol: Int, labCol: Int, bold: Boolean, shadow: Int) {
        num.typeface = Typeface.create(if (bold) "sans-serif-black" else "sans-serif-medium", Typeface.NORMAL)
        if (shadow != 0) num.setShadowLayer(1.5f * dp, 0f, 2f * dp, shadow) else num.clearShadowLayer()
        num.color = numCol
        if (st.holding) {
            val sec = (SystemClock.uptimeMillis() - holdStart) / 1000f
            num.textSize = r * 0.5f
            c.drawText(String.format(Locale.US, "%.1f", sec), cx, cy + num.textSize * 0.2f, num)
            label.textSize = r * 0.24f
            label.color = labCol
            c.drawText("drawing", cx, cy + r * 0.5f, label)
            return
        }
        fun txt(v: Int) = when { v > 0 -> v.toString(); v == 0 -> "done"; else -> "+${-v}" }
        fun size(s: String) = if (s == "done") r * 0.4f else r * 0.82f
        val baseY = cy
        if (animating && st.t < 320f) {
            val p = ease(st.t / 320f)
            val dy = r * 0.6f * (if (down) -1f else 1f)
            val a = txt(from)
            num.textSize = size(a)
            num.alpha = ((1f - p) * 255f).toInt()
            c.drawText(a, cx, baseY + num.textSize * 0.36f + dy * p, num)
            val b = txt(to)
            num.textSize = size(b)
            num.alpha = (p * 255f).toInt()
            c.drawText(b, cx, baseY + num.textSize * 0.36f - dy * (1f - p), num)
            num.alpha = 255
        } else {
            val s = txt(left)
            num.textSize = size(s)
            c.drawText(s, cx, baseY + num.textSize * 0.36f, num)
        }
    }

    private fun softShadow(c: Canvas, x: Float, y: Float, rad: Float, color: Int) {
        val a = Color.alpha(color)
        fill.shader = RadialGradient(x, y, rad * 1.2f, intArrayOf(color, color, Color.argb(0, Color.red(color), Color.green(color), Color.blue(color))),
            floatArrayOf(0f, 0.75f, 1f), Shader.TileMode.CLAMP)
        fill.alpha = 255
        if (a > 0) c.drawCircle(x, y, rad * 1.2f, fill)
        fill.shader = null
    }

    override fun onDraw(c: Canvas) {
        when (pal.theme) {
            "candy" -> drawCandy(c)
            "aero" -> drawAero(c)
            else -> drawMain(c)
        }
    }

    // ---------------------------------------------------------------- Dark: flat disc, thin ring
    private fun drawMain(c: Canvas) {
        val st = state()
        val cx = width / 2f
        val cy = height / 2f
        val r = circleR
        ripple(c, st, cx, cy, r, pal.accent)
        val (sx, sy) = bounce(st)
        c.save()
        c.scale(sx, sy, cx, cy)
        softShadow(c, cx, cy + 3f * dp, r, 0x8C000000.toInt())
        fill.color = if (st.holding) 0xFF26221E.toInt() else 0xFF16171A.toInt()
        c.drawCircle(cx, cy, r, fill)
        val rr = r - 4.5f * dp
        ring.shader = null
        ring.strokeWidth = 4f * dp
        ring.color = 0xFF2C2E33.toInt()
        c.drawCircle(cx, cy, rr, ring)
        if (st.frac > 0f) {
            ring.color = if (st.done) 0xFFA4A6AC.toInt() else pal.accent
            c.drawArc(cx - rr, cy - rr, cx + rr, cy + rr, -90f, 360f * st.frac, false, ring)
        }
        ring.strokeWidth = 1.4f * dp
        ring.color = 0xBFF3F2EF.toInt()
        c.drawCircle(cx, cy, r + 0.6f * dp, ring)
        texts(c, st, cx, cy, r, pal.ink, pal.inkMuted, false, 0)
        c.restore()
        if (animating || st.holding) postInvalidateOnAnimation()
    }

    // ---------------------------------------------------------------- Candy: candy orb in a chrome ring
    private val chrome = intArrayOf(0xFFFFFFFF.toInt(), 0xFFD9D4CF.toInt(), 0xFFFBFAF8.toInt(), 0xFF9C948D.toInt(), 0xFFE9E5E1.toInt(), 0xFF8A8079.toInt())
    private val chromeAt = floatArrayOf(0f, .18f, .42f, .55f, .72f, 1f)

    private fun drawCandy(c: Canvas) {
        val st = state()
        val cx = width / 2f
        val cy = height / 2f
        val r = circleR
        val u = r / 38f                                   // the design is drawn at R = 38
        ripple(c, st, cx, cy, r, 0xFFFFB066.toInt())
        val (sx, sy) = bounce(st)
        c.save()
        c.scale(sx, sy, cx, cy + r)                       // squash from the bottom, like a gummy on a table
        softShadow(c, cx, cy + (if (st.holding) 1f else 4f) * dp, r, 0x805A1800.toInt())
        // chrome bezel, then the dark groove the progress arc runs in
        fill.shader = LinearGradient(cx - r * .3f, cy - r, cx + r * .3f, cy + r, chrome, chromeAt, Shader.TileMode.CLAMP)
        c.drawCircle(cx, cy, r, fill)
        fill.shader = null
        fill.color = 0xFF4A2A1A.toInt()
        c.drawCircle(cx, cy, r - 3.2f * u, fill)
        val gr = r - 3.2f * u
        if (st.frac > 0f) {
            ring.strokeWidth = 3.4f * u
            ring.shader = LinearGradient(0f, cy - r, 0f, cy + r, intArrayOf(0xFFFFE0A8.toInt(), 0xFFFF7A0E.toInt(), 0xFFFF4A00.toInt()), null, Shader.TileMode.CLAMP)
            c.drawArc(cx - gr, cy - gr, cx + gr, cy + gr, -90f, 360f * st.frac, false, ring)
            ring.shader = null
        }
        // the candy body, lit from below, with the bottom caustic and pinstripes
        val br = r - 6f * u
        val base = if (st.done) intArrayOf(0xFFFFB0A0.toInt(), 0xFFE8503A.toInt(), 0xFFA02010.toInt()) else intArrayOf(0xFFFFCF7A.toInt(), 0xFFFF7A0E.toInt(), 0xFFC84000.toInt())
        fill.shader = RadialGradient(cx, cy + br * .24f, br * 1.2f, base, floatArrayOf(0f, .55f, 1f), Shader.TileMode.CLAMP)
        c.drawCircle(cx, cy, br, fill)
        c.save()
        path.reset(); path.addCircle(cx, cy, br, Path.Direction.CW)
        c.clipPath(path)
        fill.shader = null
        fill.color = 0x24FFFFFF
        var y = cy - br
        while (y < cy + br) { c.drawRect(cx - br, y, cx + br, y + 1f * dp, fill); y += 2.6f * dp }
        oval.set(cx - br * .75f, cy + br * .7f - br * .45f, cx + br * .75f, cy + br * .7f + br * .45f)
        fill.shader = RadialGradient(cx, cy + br * 1.05f, br * .9f, intArrayOf(0xF2FFF2A0.toInt(), 0x00FFF2A0), null, Shader.TileMode.CLAMP)
        c.drawOval(oval, fill)
        if (st.holding) { fill.shader = null; fill.color = 0x407A2000; c.drawCircle(cx, cy, br, fill) }
        c.restore()
        // top gloss
        oval.set(cx - r * .62f, cy - r * .42f - r * .34f, cx + r * .62f, cy - r * .42f + r * .34f)
        fill.shader = LinearGradient(0f, oval.top, 0f, oval.bottom, intArrayOf(if (st.holding) 0x99FFFFFF.toInt() else 0xFAFFFFFF.toInt(), 0x1AFFFFFF), null, Shader.TileMode.CLAMP)
        c.drawOval(oval, fill)
        fill.shader = null
        ring.strokeWidth = 1f * dp
        ring.color = 0xE6FFFFFF.toInt()
        c.drawCircle(cx, cy, r + .5f * dp, ring)
        texts(c, st, cx, cy + r * .04f, r, 0xFFFFFFFF.toInt(), 0xF0FFFFFF.toInt(), true, 0xFFB33A00.toInt())
        c.restore()
        if (animating || st.holding) postInvalidateOnAnimation()
    }

    // ---------------------------------------------------------------- Aero: glass drop with a liquid level
    private val rainbow = intArrayOf(0xFFFF7AD9.toInt(), 0xFFFFD166.toInt(), 0xFFB6FF5A.toInt(), 0xFF5EE7FF.toInt(), 0xFFA87BFF.toInt(), 0xFFFF7AD9.toInt())
    private var rimShader: Shader? = null
    private var rimFor = 0f
    private val bubbles = arrayOf(floatArrayOf(-.42f, .55f, 1.6f), floatArrayOf(.3f, .35f, 1.2f), floatArrayOf(.5f, .7f, 1f), floatArrayOf(-.15f, .2f, 1.1f), floatArrayOf(.05f, .62f, 1.4f))

    private fun drawAero(c: Canvas) {
        val st = state()
        val cx = width / 2f
        val cy = height / 2f
        val r = circleR
        val u = r / 38f                                   // the design is drawn at R = 38
        ripple(c, st, cx, cy, r, 0xE6FFFFFF.toInt())
        val (sx, sy) = bounce(st)
        c.save()
        c.scale(sx, sy, cx, cy)
        fill.shader = null
        fill.color = 0x40003030
        c.drawCircle(cx, cy + 3f * u, r, fill)
        fill.color = 0x59E9FFF6
        c.drawCircle(cx, cy, r, fill)

        // liquid: level = puffs left / guide; slosh after a puff
        val ri = r - 3f * u
        val level = st.frac
        val y0 = cy + ri - 2f * ri * level
        val amp = if (animating && st.t < 550f) 2.4f * u * (1f - st.t / 550f) else 0f
        val ph = if (animating) st.t / 1000f * 14f else 0f
        c.save()
        path.reset(); path.addCircle(cx, cy, ri, Path.Direction.CW)
        c.clipPath(path)
        val surf = Path()
        for (i in 0..16) {
            val x = cx - ri - 2f * u + (2f * ri + 4f * u) * i / 16f
            val y = y0 + sin(i * .9f + ph) * amp + sin(i * .45f - ph * .7f) * amp * .5f
            if (i == 0) surf.moveTo(x, y) else surf.lineTo(x, y)
        }
        path.reset(); path.addPath(surf)
        path.lineTo(cx + ri + 2f * u, cy + r + 2f * u); path.lineTo(cx - ri - 2f * u, cy + r + 2f * u); path.close()
        fill.shader = LinearGradient(0f, cy - ri, 0f, cy + ri, intArrayOf(0xF2D6FF6A.toInt(), 0xE65FD47A.toInt(), 0xF20A8A88.toInt()), floatArrayOf(0f, .45f, 1f), Shader.TileMode.CLAMP)
        c.drawPath(path, fill)
        fill.shader = null
        ring.shader = null
        ring.strokeWidth = 1.1f * u
        for (k in 0..2) {
            val yy = y0 + (8f + k * 7f) * u
            if (yy < cy + ri - 2f * u) {
                ring.color = Color.argb((255 * (.45f - k * .12f)).toInt(), 0xF4, 0xFF, 0xD0)
                path.reset(); path.moveTo(cx - ri * .7f, yy); path.quadTo(cx - ri * .52f, yy - 3f * u, cx - ri * .35f, yy); path.quadTo(cx - ri * .17f, yy + 3f * u, cx, yy)
                path.quadTo(cx + ri * .17f, yy - 3f * u, cx + ri * .35f, yy); path.quadTo(cx + ri * .52f, yy + 3f * u, cx + ri * .7f, yy)
                c.drawPath(path, ring)
            }
        }
        ring.strokeWidth = .7f * u
        ring.color = 0xBFFFFFFF.toInt()
        for (b in bubbles) { val yy = cy + ri * b[1]; if (yy > y0 + 4f * u) c.drawCircle(cx + ri * b[0], yy, b[2] * u, ring) }
        ring.strokeWidth = 1.8f * u
        ring.color = 0xF2FBFFE8.toInt()
        c.drawPath(surf, ring)
        c.restore()

        // the glass: soap-film rim (two strokes stand in for a blur), highlights, outline
        if (rimShader == null || rimFor != r) { rimShader = SweepGradient(cx, cy, rainbow, null); rimFor = r }
        ring.shader = rimShader
        ring.strokeWidth = 6f * u; ring.alpha = 70
        c.drawCircle(cx, cy, r - 3f * u, ring)
        ring.strokeWidth = 3f * u; ring.alpha = 140
        c.drawCircle(cx, cy, r - 3f * u, ring)
        ring.shader = null; ring.alpha = 255
        path.reset()
        path.moveTo(cx - r * .62f, cy - r * .22f)
        path.cubicTo(cx - r * .6f, cy - r * .72f, cx - r * .1f, cy - r * .86f, cx + r * .3f, cy - r * .78f)
        path.cubicTo(cx + r * .05f, cy - r * .62f, cx - r * .38f, cy - r * .48f, cx - r * .62f, cy - r * .22f)
        path.close()
        fill.shader = LinearGradient(0f, cy - r * .86f, 0f, cy - r * .22f, intArrayOf(0xF2FFFFFF.toInt(), 0x0DFFFFFF), null, Shader.TileMode.CLAMP)
        c.drawPath(path, fill)
        fill.shader = null
        fill.color = 0xCCFFFFFF.toInt()
        c.save(); c.rotate(-40f, cx + r * .5f, cy + r * .5f)
        oval.set(cx + r * .5f - r * .12f, cy + r * .5f - r * .07f, cx + r * .5f + r * .12f, cy + r * .5f + r * .07f); c.drawOval(oval, fill)
        c.restore()
        ring.strokeWidth = 1.4f * u; ring.color = 0xF2FFFFFF.toInt()
        c.drawCircle(cx, cy, r, ring)
        ring.strokeWidth = 1f; ring.color = 0x59063C3C
        c.drawCircle(cx, cy, r + 1f * u, ring)
        if (st.over) {
            ring.strokeWidth = 6f * u; ring.color = 0x40D4FF6A
            c.drawCircle(cx, cy, r + 3f * u, ring)
            ring.strokeWidth = 3f * u; ring.color = 0xFF9BE82A.toInt()
            c.drawCircle(cx, cy, r + 3f * u, ring)
        }
        // fixed milky disc with the number, readable at full, half and empty
        fill.color = if (st.holding) 0xF5EAFFD8.toInt() else 0xF5F6FFFB.toInt()
        c.drawCircle(cx, cy, r * .5f, fill)
        ring.strokeWidth = 1.2f * u; ring.color = 0xFFFFFFFF.toInt()
        c.drawCircle(cx, cy, r * .5f, ring)
        ring.strokeWidth = 1f; ring.color = 0x400A5A5A
        c.drawCircle(cx, cy, r * .5f + .8f * u, ring)
        texts(c, st, cx, cy, r * .62f, 0xFF06343A.toInt(), 0xFF244F4E.toInt(), true, 0)
        c.restore()
        if (animating || st.holding) postInvalidateOnAnimation()
    }
}

/** The ✕ target shown at the bottom while dragging the bubble. */
class TrashView(ctx: Context) : View(ctx) {
    private val dp = resources.displayMetrics.density
    var pal: BubblePalette = BubblePalette.DEFAULT
        set(v) {
            field = v
            invalidate()
        }
    private var hot = false
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeWidth = 3f * dp
    }

    fun setHot(h: Boolean) {
        if (h != hot) {
            hot = h
            invalidate()
        }
    }

    override fun onDraw(c: Canvas) {
        val cx = width / 2f
        val cy = height / 2f
        val r = (if (hot) 0.5f else 0.4f) * width
        fill.color = if (hot) pal.trashHot else pal.trash
        c.drawCircle(cx, cy, r, fill)
        line.color = pal.ink
        val a = 8f * dp
        c.drawLine(cx - a, cy - a, cx + a, cy + a, line)
        c.drawLine(cx + a, cy - a, cx - a, cy + a, line)
    }
}
