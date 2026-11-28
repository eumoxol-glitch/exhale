package app.exhale

import android.animation.ValueAnimator
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import kotlin.math.hypot
import kotlin.math.max

/**
 * Runs while a session is open. Shows the session in a notification, and the floating
 * bubble whenever the app itself is not on screen.
 * Tap the bubble = puff. Hold = timed puff. Drag it onto the ✕ to hide it for this session.
 */
class BubbleService : Service() {

    companion object {
        @Volatile
        var instance: BubbleService? = null

        @Volatile
        var appVisible = true

        private const val CH = "session"
        private const val NID = 7
        const val ACT_PUFF = "app.exhale.PUFF"
        const val ACT_SHOW = "app.exhale.SHOW"
        const val ACT_UNDO = "app.exhale.UNDO"
        const val ACT_END = "app.exhale.END"

        fun refresh() {
            instance?.let { s -> s.main.post { s.update() } }
        }
    }

    val main = Handler(Looper.getMainLooper())
    private lateinit var wm: WindowManager
    private var bubble: BubbleView? = null
    private var trash: TrashView? = null
    private var dismissed = false
    private var lastLeft: Int? = null
    private val dp get() = resources.displayMetrics.density

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
        wm = getSystemService(WindowManager::class.java)
        val ch = NotificationChannel(CH, "Running session", NotificationManager.IMPORTANCE_LOW).apply {
            description = "Shows the session in progress, with +1 puff, Undo and End buttons"
            setShowBadge(false)
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        goForeground()
        when (intent?.action) {
            ACT_PUFF -> puff(0L)
            ACT_SHOW -> dismissed = false
            ACT_UNDO -> undo()
            ACT_END -> {
                Store.endSession(this)
                MainActivity.live?.syncWeb()
            }
        }
        update()
        return START_STICKY
    }

    override fun onDestroy() {
        removeBubble()
        hideTrash()
        if (instance === this) instance = null
        super.onDestroy()
    }

    private fun goForeground() {
        val n = buildNotif(Store.session(this))
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NID, n)
        }
    }

    fun update() {
        val s = Store.session(this)
        if (!s.on) {
            removeBubble()
            hideTrash()
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return
        }
        val n = Store.count(this)
        val left = s.limP - n
        val show = !appVisible && !dismissed && Settings.canDrawOverlays(this)
        if (show && bubble == null) addBubble()
        if (!show && bubble != null) removeBubble()
        bubble?.setPalette(Store.palette(this))
        bubble?.setCounts(left, s.limP)

        val prev = lastLeft
        if (prev != null && left < prev && s.vib && !appVisible) {
            if (left == 0) vibrate(longArrayOf(0, 200, 120, 200, 120, 400)) else if (left > 0) vibrate(longArrayOf(0, 25))
        }
        lastLeft = left
        getSystemService(NotificationManager::class.java).notify(NID, buildNotif(s, n))
    }

    private fun puff(durationMs: Long) {
        Store.addPuff(this, durationMs)
        update()
        MainActivity.live?.syncWeb()
    }

    private fun undo() {
        if (Store.undoPuff(this)) {
            if (Store.session(this).vib) vibrate(longArrayOf(0, 10, 60, 10))
            update()
            MainActivity.live?.syncWeb()
        }
    }

    // ---------- notification ----------

    private fun buildNotif(s: Sess, n: Int = Store.count(this)): Notification {
        val left = s.limP - n
        val open = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val title = if (left <= 0) "That's a session" else "Session · ${max(0, left)} puff${if (left == 1) "" else "s"} left"
        val text = "$n of ${s.limP} puffs" + (if (s.prod.isNotEmpty()) " · ${s.prod}" else "")
        val b = Notification.Builder(this, CH)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setColor(Store.palette(this).accent)
            .setContentIntent(open)
        if (s.t > 0L) b.setWhen(s.t).setShowWhen(true).setUsesChronometer(true)
        // Bubble on: +1 puff, Undo, End. Bubble hidden: +1 puff, Undo, Show bubble (End is in the app).
        b.addAction(Notification.Action.Builder(null as Icon?, "+1 puff", serviceIntent(ACT_PUFF, 1)).build())
        b.addAction(Notification.Action.Builder(null as Icon?, "Undo", serviceIntent(ACT_UNDO, 3)).build())
        if (dismissed) b.addAction(Notification.Action.Builder(null as Icon?, "Show bubble", serviceIntent(ACT_SHOW, 2)).build())
        else b.addAction(Notification.Action.Builder(null as Icon?, "End", serviceIntent(ACT_END, 4)).build())
        return b.build()
    }

    private fun serviceIntent(action: String, code: Int): PendingIntent = PendingIntent.getService(
        this, code,
        Intent(this, BubbleService::class.java).setAction(action),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    // ---------- bubble window ----------

    private fun screenW(): Int =
        if (Build.VERSION.SDK_INT >= 30) wm.currentWindowMetrics.bounds.width() else resources.displayMetrics.widthPixels

    private fun screenH(): Int =
        if (Build.VERSION.SDK_INT >= 30) wm.currentWindowMetrics.bounds.height() else resources.displayMetrics.heightPixels

    private fun overlayParams(w: Int, h: Int, extraFlags: Int = 0) = WindowManager.LayoutParams(
        w, h,
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or extraFlags,
        PixelFormat.TRANSLUCENT
    ).apply { gravity = Gravity.TOP or Gravity.START }

    private fun clamp(lp: WindowManager.LayoutParams, size: Int) {
        lp.x = lp.x.coerceIn(0, max(0, screenW() - size))
        lp.y = lp.y.coerceIn(0, max(0, screenH() - size))
    }

    private fun addBubble() {
        val v = BubbleView(this)
        val size = v.sizePx
        val prefs = Store.prefs(this)
        val lp = overlayParams(size, size).apply {
            x = prefs.getInt("bx", screenW() - size)
            y = prefs.getInt("by", (screenH() * 0.35f).toInt())
        }
        clamp(lp, size)
        v.setOnTouchListener(Touch(v, lp))
        try {
            wm.addView(v, lp)
            bubble = v
        } catch (e: Exception) {
            bubble = null
        }
    }

    private fun removeBubble() {
        bubble?.let {
            try {
                wm.removeView(it)
            } catch (e: Exception) {
            }
        }
        bubble = null
    }

    private fun safeUpdate(v: View, lp: WindowManager.LayoutParams) {
        if (v.isAttachedToWindow) try {
            wm.updateViewLayout(v, lp)
        } catch (e: Exception) {
        }
    }

    private val trashSize get() = (72f * dp).toInt()
    private val trashX get() = screenW() / 2 - trashSize / 2
    private val trashY get() = screenH() - trashSize - (96f * dp).toInt()

    private fun showTrash() {
        if (trash != null) return
        val t = TrashView(this)
        t.pal = Store.palette(this)
        val lp = overlayParams(trashSize, trashSize, WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE).apply {
            x = trashX
            y = trashY
        }
        try {
            wm.addView(t, lp)
            trash = t
        } catch (e: Exception) {
        }
    }

    private fun hideTrash() {
        trash?.let {
            try {
                wm.removeView(it)
            } catch (e: Exception) {
            }
        }
        trash = null
    }

    private fun overTrash(lp: WindowManager.LayoutParams, size: Int): Boolean {
        val cx = lp.x + size / 2f
        val cy = lp.y + size / 2f
        val tx = trashX + trashSize / 2f
        val ty = trashY + trashSize / 2f
        return hypot(cx - tx, cy - ty) < 64f * dp
    }

    private fun snapToEdge(v: BubbleView, lp: WindowManager.LayoutParams) {
        val size = v.sizePx
        clamp(lp, size)
        val target = if (lp.x + size / 2 < screenW() / 2) 0 else screenW() - size
        Store.prefs(this).edit().putInt("bx", target).putInt("by", lp.y).apply()
        ValueAnimator.ofInt(lp.x, target).apply {
            duration = 220
            interpolator = DecelerateInterpolator()
            addUpdateListener {
                lp.x = it.animatedValue as Int
                safeUpdate(v, lp)
            }
            start()
        }
    }

    private inner class Touch(val v: BubbleView, val lp: WindowManager.LayoutParams) : View.OnTouchListener {
        private var rx = 0f
        private var ry = 0f
        private var x0 = 0
        private var y0 = 0
        private var moved = false
        private var holding = false
        private var t0 = 0L
        private val slop = ViewConfiguration.get(this@BubbleService).scaledTouchSlop * 1.5f
        private val hold = Runnable {
            if (!moved) {
                holding = true
                v.startHold()
                if (Store.session(this@BubbleService).vib) vibrate(longArrayOf(0, 15))
            }
        }

        override fun onTouch(view: View, e: MotionEvent): Boolean {
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    rx = e.rawX; ry = e.rawY; x0 = lp.x; y0 = lp.y
                    moved = false; holding = false
                    t0 = SystemClock.uptimeMillis()
                    v.setPressedNow(true)
                    main.postDelayed(hold, 350)
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = e.rawX - rx
                    val dy = e.rawY - ry
                    if (!moved && !holding && hypot(dx, dy) > slop) {
                        moved = true
                        main.removeCallbacks(hold)
                        v.setPressedNow(false)
                        showTrash()
                    }
                    if (moved) {
                        lp.x = (x0 + dx).toInt()
                        lp.y = (y0 + dy).toInt()
                        safeUpdate(v, lp)
                        trash?.setHot(overTrash(lp, v.sizePx))
                    }
                }
                MotionEvent.ACTION_UP -> {
                    main.removeCallbacks(hold)
                    v.setPressedNow(false)
                    when {
                        moved -> {
                            val hit = overTrash(lp, v.sizePx)
                            hideTrash()
                            if (hit) {
                                dismissed = true
                                removeBubble()
                                update()
                            } else {
                                snapToEdge(v, lp)
                            }
                        }
                        holding -> {
                            v.endHold()
                            puff(SystemClock.uptimeMillis() - t0)
                        }
                        else -> puff(0L)
                    }
                }
                MotionEvent.ACTION_CANCEL -> {
                    main.removeCallbacks(hold)
                    v.setPressedNow(false)
                    if (holding) v.endHold()
                    hideTrash()
                }
            }
            return true
        }
    }

    private fun vibrate(pattern: LongArray) {
        try {
            val vib: Vibrator = if (Build.VERSION.SDK_INT >= 31) {
                getSystemService(VibratorManager::class.java).defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Vibrator::class.java)
            }
            vib.vibrate(VibrationEffect.createWaveform(pattern, -1))
        } catch (e: Exception) {
        }
    }
}
