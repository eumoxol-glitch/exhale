package app.exhale.perftest

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ComposeShader
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.PorterDuff
import android.graphics.RectF
import android.graphics.SweepGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import android.os.SystemClock
import android.view.View
import java.util.Locale
import kotlin.math.PI
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * The floating circle: puffs left in the middle, a rim that shrinks as puffs go down.
 * Each puff: the circle pulses, a ripple spreads out, the number slides to the new value.
 * While held: shows the seconds of the draw.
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
    private val body = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        setShadowLayer(8f * dp, 0f, 3f * dp, BubblePalette.DEFAULT.shadow)
    }
    private val num = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create("sans-serif-light", Typeface.NORMAL)
    }
    private val label = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
    }
    private val clip = Path()

    init {
        setLayerType(LAYER_TYPE_SOFTWARE, null) // needed for the soft shadow
    }

    fun setCounts(newLeft: Int, limit: Int) {
        lim = limit.coerceAtLeast(1)
        val prev = shown
        if (prev == null) {
            left = newLeft
            shown = newLeft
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
        body.setShadowLayer(8f * dp, 0f, 3f * dp, p.shadow)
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

    private fun currentRim(): Float =
        if (animating) rimFrom + (to - rimFrom) * ease(elapsed() / 450f) else left.toFloat()

    /** Draw-time stats for the lab: average and worst onDraw in microseconds. */
    var drawN = 0; var drawSumUs = 0L; var drawMaxUs = 0L

    /** Lab only: keep the shimmer moving (to measure the cost of a continuous animation). */
    var shimmerAlways = false

    override fun onDraw(c: Canvas) {
        val t0 = System.nanoTime()
        when (pal.theme) {
            "candy" -> drawCandy(c)
            "aero" -> drawAero(c)
            else -> drawMain(c)
        }
        val us = (System.nanoTime() - t0) / 1000
        drawN++; drawSumUs += us; if (us > drawMaxUs) drawMaxUs = us
    }

    private fun drawMain(c: Canvas) {
        val t = elapsed()
        if (animating && t >= 600f) animating = false
        val cx = width / 2f
        val cy = height / 2f
        val r = circleR
        val done = left <= 0
        val holding = holdStart > 0L
        val frac = (currentRim() / lim).coerceIn(0f, 1f)
        val col = when {
            done -> pal.alert
            left.toFloat() / lim <= 0.2f -> pal.accent
            else -> pal.calm
        }

        // ripple spreading out from the rim
        if (animating && down && t < 550f) {
            val p = t / 550f
            ring.color = col
            ring.alpha = ((1f - p) * 150f).toInt()
            ring.strokeWidth = (5f * (1f - p) + 1f) * dp
            c.drawCircle(cx, cy, r * (1f + 0.3f * ease(p)), ring)
        }

        var s = if (animating && down) 1f + 0.08f * sin(PI * min(1f, t / 350f)).toFloat() else 1f
        if (pressedNow) s *= 0.94f
        c.save()
        c.scale(s, s, cx, cy)

        val colors = when {
            holding -> intArrayOf(pal.hold1, pal.hold2)
            done -> intArrayOf(pal.done1, pal.done2)
            else -> intArrayOf(pal.body1, pal.body2)
        }
        body.shader = RadialGradient(cx, cy - r * 0.3f, r * 1.1f, colors, null, Shader.TileMode.CLAMP)
        c.drawCircle(cx, cy, r, body)

        val sw = r * 0.13f
        val rr = r - sw / 2f
        ring.strokeWidth = sw
        ring.color = pal.track
        c.drawCircle(cx, cy, rr, ring)
        if (frac > 0f) {
            ring.color = col
            c.drawArc(cx - rr, cy - rr, cx + rr, cy + rr, -90f, 360f * frac, false, ring)
        }

        clip.reset()
        clip.addCircle(cx, cy, r - sw, Path.Direction.CW)
        c.save()
        c.clipPath(clip)
        label.textSize = r * 0.22f
        val numCol = if (done) pal.alertInk else pal.ink

        if (holding) {
            val sec = (SystemClock.uptimeMillis() - holdStart) / 1000f
            num.textSize = r * 0.5f
            num.color = pal.onCalm
            c.drawText(String.format(Locale.US, "%.1f", sec), cx, cy - r * 0.05f + num.textSize * 0.35f, num)
            label.color = pal.calm
            c.drawText("drawing", cx, cy + r * 0.52f, label)
        } else {
            num.textSize = r * 0.78f
            val numY = cy - r * 0.1f + num.textSize * 0.35f
            if (animating && t < 320f) {
                val p = ease(t / 320f)
                val dy = r * 0.55f * (if (down) -1f else 1f)
                num.color = pal.ink
                num.alpha = ((1f - p) * 255f).toInt()
                c.drawText(max(0, from).toString(), cx, numY + dy * p, num)
                num.color = numCol
                num.alpha = (p * 255f).toInt()
                c.drawText(max(0, to).toString(), cx, numY - dy * (1f - p), num)
            } else {
                num.color = numCol
                c.drawText(max(0, left).toString(), cx, numY, num)
            }
            label.color = if (done) pal.alertSoft else pal.inkMuted
            val txt = when {
                left < 0 -> "+${-left} over"
                done -> "put down"
                else -> "left"
            }
            c.drawText(txt, cx, cy + r * 0.52f, label)
        }
        c.restore()
        c.restore()

        if (animating || holding) postInvalidateOnAnimation()
    }

    // ---------------------------------------------------------------- shared state for the skins
    private class St(val t: Float, val done: Boolean, val holding: Boolean, val frac: Float, val col: Int)

    private fun state(): St {
        val t = elapsed()
        if (animating && t >= 600f) animating = false
        val done = left <= 0
        val col = when {
            done -> pal.alert
            left.toFloat() / lim <= 0.2f -> pal.accent
            else -> pal.calm
        }
        return St(t, done, holdStart > 0L, (currentRim() / lim).coerceIn(0f, 1f), col)
    }

    /** Squash on press (wide and short), a springy bounce after a puff. Returns (sx, sy). */
    private fun squash(st: St): Pair<Float, Float> {
        var sx = 1f
        var sy = 1f
        if (animating && down && st.t < 600f) {
            // damped spring: overshoot then settle
            val p = st.t / 600f
            val k = (sin(p * PI * 3).toFloat() * (1f - p)) * 0.09f
            sx = 1f + k
            sy = 1f - k * 0.8f
        }
        if (pressedNow) { sx *= 1.05f; sy *= 0.9f }
        return sx to sy
    }

    private fun ripple(c: Canvas, st: St, cx: Float, cy: Float, r: Float) {
        if (animating && down && st.t < 550f) {
            val p = st.t / 550f
            ring.shader = null
            ring.color = st.col
            ring.alpha = ((1f - p) * 150f).toInt()
            ring.strokeWidth = (5f * (1f - p) + 1f) * dp
            c.drawCircle(cx, cy, r * (1f + 0.3f * ease(p)), ring)
        }
    }

    private fun texts(c: Canvas, st: St, cx: Float, cy: Float, r: Float, numPaint: Paint, numCol: Int, labCol: Int, holdCol: Int, holdLab: Int) {
        label.textSize = r * 0.22f
        if (st.holding) {
            val sec = (SystemClock.uptimeMillis() - holdStart) / 1000f
            numPaint.textSize = r * 0.5f
            numPaint.color = holdCol
            c.drawText(String.format(Locale.US, "%.1f", sec), cx, cy - r * 0.05f + numPaint.textSize * 0.35f, numPaint)
            label.color = holdLab
            c.drawText("drawing", cx, cy + r * 0.52f, label)
            return
        }
        numPaint.textSize = r * 0.8f
        val numY = cy - r * 0.1f + numPaint.textSize * 0.35f
        if (animating && st.t < 320f) {
            val p = ease(st.t / 320f)
            val dy = r * 0.55f * (if (down) -1f else 1f)
            numPaint.color = numCol
            numPaint.alpha = ((1f - p) * 255f).toInt()
            c.drawText(max(0, from).toString(), cx, numY + dy * p, numPaint)
            numPaint.alpha = (p * 255f).toInt()
            c.drawText(max(0, to).toString(), cx, numY - dy * (1f - p), numPaint)
            numPaint.alpha = 255
        } else {
            numPaint.color = numCol
            c.drawText(max(0, left).toString(), cx, numY, numPaint)
        }
        label.color = labCol
        val txt = when {
            left < 0 -> "+${-left} over"
            st.done -> "put down"
            else -> "left"
        }
        c.drawText(txt, cx, cy + r * 0.52f, label)
    }

    // ---------------------------------------------------------------- Candy Gloss: hard candy plastic orb
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val shadowP = Paint(Paint.ANTI_ALIAS_FLAG)
    private val juicy = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create("sans-serif-black", Typeface.NORMAL)
    }
    private val oval = RectF()

    private fun drawCandy(c: Canvas) {
        val st = state()
        val cx = width / 2f
        val cy = height / 2f
        val r = circleR
        ripple(c, st, cx, cy, r)
        val (sx, sy) = squash(st)
        c.save()
        c.scale(sx, sy, cx, cy + r) // squash from the bottom, like a gummy on a table

        // body: lit from below (refraction), deep at the rim
        val base = when { st.holding -> pal.hold2; st.done -> pal.done2; else -> st.col }
        val light = when { st.holding -> pal.hold1; st.done -> pal.done1; else -> pal.body1 }
        contactShadow(c, cx, cy + r * 0.12f, r * 1.04f)
        fill.shader = RadialGradient(cx, cy + r * 0.75f, r * 1.55f,
            intArrayOf(light, base, darker(base, 0.55f)), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
        c.drawCircle(cx, cy, r, fill)
        // caustic glow at the bottom
        fill.shader = RadialGradient(cx, cy + r * 0.85f, r * 0.7f, intArrayOf(0x88FFFFFF.toInt(), 0x00FFFFFF), null, Shader.TileMode.CLAMP)
        c.drawCircle(cx, cy, r, fill)

        // progress rim as a glossy tube
        val sw = r * 0.14f
        val rr = r - sw / 2f - 1f * dp
        ring.shader = null
        ring.strokeWidth = sw
        ring.color = 0x55FFFFFF
        c.drawCircle(cx, cy, rr, ring)
        if (st.frac > 0f) {
            ring.color = if (st.holding) pal.hold1 else 0xFFFFFFFF.toInt()
            ring.alpha = 235
            c.drawArc(cx - rr, cy - rr, cx + rr, cy + rr, -90f, 360f * st.frac, false, ring)
        }

        // top specular: a big soft oval, then a hard little window glint
        oval.set(cx - r * 0.62f, cy - r * 0.93f, cx + r * 0.62f, cy - r * 0.12f)
        fill.shader = LinearGradient(0f, oval.top, 0f, oval.bottom, 0xE6FFFFFF.toInt(), 0x00FFFFFF, Shader.TileMode.CLAMP)
        c.drawOval(oval, fill)
        fill.shader = null
        fill.color = 0xCCFFFFFF.toInt()
        oval.set(cx - r * 0.42f, cy - r * 0.78f, cx - r * 0.22f, cy - r * 0.64f)
        c.drawOval(oval, fill)

        // bold juicy number, white with a dark drop for depth
        juicy.setShadowLayer(2f * dp, 0f, 1.5f * dp, darker(base, 0.4f))
        texts(c, st, cx, cy + r * 0.04f, r, juicy, 0xFFFFFFFF.toInt(), 0xF0FFFFFF.toInt(), 0xFFFFFFFF.toInt(), 0xF0FFFFFF.toInt())
        c.restore()
        if (animating || st.holding) postInvalidateOnAnimation()
    }

    /** Soft shadow as a radial gradient: no shadow layer, so it also works on a hardware layer. */
    private fun contactShadow(c: Canvas, x: Float, y: Float, rad: Float) {
        shadowP.shader = RadialGradient(x, y, rad * 1.18f, intArrayOf(pal.shadow, pal.shadow, withA(pal.shadow, 0)), floatArrayOf(0f, 0.72f, 1f), Shader.TileMode.CLAMP)
        c.drawCircle(x, y, rad * 1.18f, shadowP)
    }

    private fun darker(c: Int, f: Float): Int =
        Color.argb(Color.alpha(c), (Color.red(c) * f).toInt(), (Color.green(c) * f).toInt(), (Color.blue(c) * f).toInt())

    // ---------------------------------------------------------------- Frutiger Aero: dew drop / soap bubble
    private val film = Paint(Paint.ANTI_ALIAS_FLAG)
    private val filmM = Matrix()
    private val glow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create("sans-serif", Typeface.NORMAL)
    }
    private val rainbow = intArrayOf(0xFFFF6EC7.toInt(), 0xFFFFD36E.toInt(), 0xFF8CFF6E.toInt(), 0xFF6ED8FF.toInt(), 0xFFA46EFF.toInt(), 0xFFFF6EC7.toInt())
    private var filmShader: Shader? = null
    private var filmFor = 0f

    private fun drawAero(c: Canvas) {
        val st = state()
        val cx = width / 2f
        val cy = height / 2f
        val r = circleR
        ripple(c, st, cx, cy, r)
        val (sx, sy) = squash(st)
        c.save()
        c.scale(sx, sy, cx, cy)

        // soft shadow + clear body: almost transparent centre, brighter edge (a water drop)
        contactShadow(c, cx, cy + r * 0.1f, r * 1.02f)
        val tint = when { st.holding -> pal.hold2; st.done -> pal.done2; else -> pal.body2 }
        fill.shader = RadialGradient(cx, cy + r * 0.1f, r, intArrayOf(withA(pal.body1, 0x40), withA(tint, 0x70), withA(0xFFFFFFFF.toInt(), 0xC0)),
            floatArrayOf(0f, 0.72f, 1f), Shader.TileMode.CLAMP)
        c.drawCircle(cx, cy, r, fill)

        // soap-film: a rainbow sweep, only near the edge, slowly turning while anything animates
        if (filmShader == null || filmFor != r) {
            val sweep = SweepGradient(cx, cy, rainbow, null)
            val mask = RadialGradient(cx, cy, r, intArrayOf(0x00000000, 0x00000000, 0x99000000.toInt()), floatArrayOf(0f, 0.6f, 1f), Shader.TileMode.CLAMP)
            filmShader = ComposeShader(sweep, mask, PorterDuff.Mode.DST_IN)
            filmFor = r
        }
        val turn = (SystemClock.uptimeMillis() % 12000L) / 12000f * 360f
        filmM.setRotate(turn, cx, cy)
        filmShader!!.setLocalMatrix(filmM)
        film.shader = filmShader
        c.drawCircle(cx, cy, r, film)

        // progress rim: a thin bright line of light just inside the edge
        val sw = r * 0.08f
        val rr = r - sw * 1.6f
        ring.shader = null
        ring.strokeWidth = sw
        ring.color = withA(0xFFFFFFFF.toInt(), 0x50)
        c.drawCircle(cx, cy, rr, ring)
        if (st.frac > 0f) {
            ring.color = st.col
            c.drawArc(cx - rr, cy - rr, cx + rr, cy + rr, -90f, 360f * st.frac, false, ring)
        }

        // highlights: crescent top-left, small sharp dot, faint reflected light at the bottom
        ring.strokeWidth = r * 0.09f
        ring.color = 0xD0FFFFFF.toInt()
        c.drawArc(cx - r * 0.78f, cy - r * 0.78f, cx + r * 0.78f, cy + r * 0.78f, 200f, 55f, false, ring)
        fill.shader = null
        fill.color = 0xF0FFFFFF.toInt()
        c.drawCircle(cx - r * 0.38f, cy - r * 0.52f, r * 0.07f, fill)
        ring.strokeWidth = r * 0.05f
        ring.color = 0x70FFFFFF
        c.drawArc(cx - r * 0.82f, cy - r * 0.82f, cx + r * 0.82f, cy + r * 0.82f, 30f, 120f, false, ring)

        glow.setShadowLayer(3f * dp, 0f, 0f, 0xE0FFFFFF.toInt())
        texts(c, st, cx, cy, r, glow, if (st.done) pal.alertInk else pal.ink, pal.inkMuted, pal.ink, pal.calm)
        c.restore()
        if (animating || st.holding || shimmerAlways) postInvalidateOnAnimation()
    }

    private fun withA(c: Int, a: Int): Int = (c and 0x00FFFFFF) or (a shl 24)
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
