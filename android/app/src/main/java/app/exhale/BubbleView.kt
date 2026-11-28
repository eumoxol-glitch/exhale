package app.exhale

import android.content.Context
import android.graphics.Canvas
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

    override fun onDraw(c: Canvas) {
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
