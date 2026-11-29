package app.exhale.perftest

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.view.FrameMetrics
import android.view.Gravity
import android.view.View
import android.view.Window
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.util.Locale

/**
 * Exhale perf test: runs the visual-effect tests from web/lab.html in this phone's WebView, then times the
 * native bubble skins, and shows one results screen with a Copy button. Separate package from Exhale:
 * it can't see or change Exhale's data. Nothing is sent anywhere.
 */
class PerfActivity : Activity() {
    private val tests = listOf(
        "idle", "glass-none", "glass-bf", "glass-bf-big", "glass-bf-static",
        "candy-css", "candy-svg", "candy-svg-live", "wave-css", "wave-canvas", "wave-gl",
        "irid-rot", "irid-prop", "irid-gl", "today-main", "today-candy", "today-aero",
    )
    private val dur = 6000
    private val h = Handler(Looper.getMainLooper())
    private val lines = mutableListOf<String>()
    private var i = -1
    private var web: WebView? = null
    private var status: TextView? = null

    // frame metrics of this window (includes the WebView's frames)
    private val frames = ArrayList<Long>()
    private var collecting = false
    private var cpu0 = 0L
    private var wall0 = 0L
    private var timeout: Runnable? = null
    private val listener = Window.OnFrameMetricsAvailableListener { _, m, _ ->
        if (collecting) synchronized(frames) { frames += m.getMetric(FrameMetrics.TOTAL_DURATION) }
    }

    private val refresh: Float by lazy { display?.refreshRate ?: 60f }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.addOnFrameMetricsAvailableListener(listener, h)
        start()
    }

    private fun start() {
        lines.clear()
        i = -1
        val loader = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        val w = WebView(this)
        w.settings.javaScriptEnabled = true
        w.settings.domStorageEnabled = true // the Today tests seed the app's state in localStorage
        w.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.url.host != "appassets.androidplatform.net"
        }
        w.addJavascriptInterface(Bridge(), "Perf")
        web = w
        val st = TextView(this).apply {
            setTextColor(Color.WHITE); setBackgroundColor(0x99000000.toInt()); textSize = 12f; setPadding(16, 8, 16, 8)
        }
        status = st
        setContentView(FrameLayout(this).apply {
            addView(w)
            addView(st, FrameLayout.LayoutParams(-2, -2, Gravity.TOP or Gravity.END).apply { topMargin = 120 })
        })
        next()
    }

    inner class Bridge {
        @JavascriptInterface
        fun start() {
            h.post { beginMeasure() }
        }

        @JavascriptInterface
        fun done(json: String) {
            h.post { finishWeb(json) }
        }
    }

    private fun beginMeasure() {
        synchronized(frames) { frames.clear() }
        collecting = true
        cpu0 = Process.getElapsedCpuTime()
        wall0 = SystemClock.elapsedRealtime()
    }

    /** "frames p50/p95 ms, slow frames %, app CPU %" for what was collected since beginMeasure. */
    private fun native(): String {
        collecting = false
        val cpu = (Process.getElapsedCpuTime() - cpu0) * 100.0 / (SystemClock.elapsedRealtime() - wall0).coerceAtLeast(1)
        val f = synchronized(frames) { frames.map { it / 1e6 }.sorted() }
        if (f.isEmpty()) return String.format(Locale.US, "shown - | appCpu %.0f%%", cpu)
        // frames Android actually put on screen per second (drops show here), and how long each took end to end
        val secs = (SystemClock.elapsedRealtime() - wall0) / 1000.0
        return String.format(Locale.US, "shown %.0f/s, latency p50 %.0f p95 %.0f ms | appCpu %.0f%%", f.size / secs, f[f.size / 2], f[(f.size * 95 / 100).coerceAtMost(f.size - 1)], cpu)
    }

    private fun finishWeb(json: String) {
        timeout?.let { h.removeCallbacks(it) }
        val r = try { JSONObject(json) } catch (e: Exception) { JSONObject() }
        val t = tests[i]
        if (i == 0) lines += String.format(Locale.US, "page %sx%s dpr %s, backdrop-filter %s, %s", r.opt("w"), r.opt("h"), r.opt("dpr"), r.opt("bf"), r.opt("ua"))
        lines += String.format(Locale.US, "%-15s fps %5s p95 %5s jank %3s | %s", t, r.opt("fps"), r.opt("p95"), r.opt("jank"), native())
        next()
    }

    private fun next() {
        i++
        if (i >= tests.size) {
            bubbles(0)
            return
        }
        val t = tests[i]
        status?.text = "Test ${i + 1} of ${tests.size + 2}: $t"
        web?.loadUrl("https://appassets.androidplatform.net/assets/web/lab.html?t=$t&dur=$dur")
        timeout = Runnable {
            lines += String.format(Locale.US, "%-15s did not finish | %s", t, native())
            next()
        }.also { h.postDelayed(it, dur + 20000L) }
    }

    // ---------------------------------------------------------------- native bubble skins
    private fun pal(theme: String, c: Map<String, String>): BubblePalette =
        BubblePalette.fromJson(JSONObject().put("theme", theme).put("colors", JSONObject(c as Map<*, *>)).toString())

    private fun bubbles(mode: Int) {
        if (mode > 1) {
            results()
            return
        }
        web?.destroy()
        web = null
        val hw = mode == 1
        val candy = pal("candy", mapOf("calm" to "#E0571F", "accent" to "#FF6A13", "alert" to "#C8321E", "ink" to "#3A1208", "inkMuted" to "#8A4A34",
            "alertInk" to "#8E1C0E", "alertSoft" to "#B0291A", "onCalm" to "#5A1E0A", "track" to "#FFCFAE", "body1" to "#FFFAF4", "body2" to "#FFC79C",
            "done1" to "#FFD6CF", "done2" to "#F08A78", "hold1" to "#FFE1C9", "hold2" to "#FF9A5C", "shadow" to "#665A1E12", "bg" to "#FFF1E4"))
        val aero = pal("aero", mapOf("calm" to "#1A9E6E", "accent" to "#0A84C6", "alert" to "#E0533D", "ink" to "#0B2A40", "inkMuted" to "#3F6A85",
            "alertInk" to "#9E2A18", "alertSoft" to "#C0402C", "onCalm" to "#08341F", "track" to "#B4DCEE", "body1" to "#F2FBFF", "body2" to "#B8E2F5",
            "done1" to "#FDE3DC", "done2" to "#F3B9AA", "hold1" to "#D4F5E2", "hold2" to "#8FDCB4", "shadow" to "#660A3A58", "bg" to "#9FD8F2"))
        val rows = listOf(
            Triple("main", BubblePalette.DEFAULT, intArrayOf(0xFF2A2F34.toInt(), 0xFF0F1113.toInt())),
            Triple("candy", candy, intArrayOf(0xFFFFFFFF.toInt(), 0xFFFFD9BB.toInt())),
            Triple("aero", aero, intArrayOf(0xFFBFE9FB.toInt(), 0xFFA8E07A.toInt())),
        )
        val views = mutableListOf<Pair<String, BubbleView>>()
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        for ((name, p, bg) in rows) {
            val row = LinearLayout(this).apply { background = GradientDrawable(GradientDrawable.Orientation.TL_BR, bg) }
            for (state in 0..2) {
                val v = BubbleView(this)
                v.setLayerType(if (hw) View.LAYER_TYPE_HARDWARE else View.LAYER_TYPE_SOFTWARE, null)
                v.setPalette(p)
                v.setCounts(if (state == 2) 0 else 9 - state * 7, 12)
                if (state == 1) v.startHold()
                row.addView(FrameLayout(this).apply { addView(v, FrameLayout.LayoutParams(v.sizePx, v.sizePx, Gravity.CENTER)) }, LinearLayout.LayoutParams(0, -1, 1f))
                views += name to v
            }
            col.addView(row, LinearLayout.LayoutParams(-1, 0, 1f))
        }
        val st = TextView(this).apply { setTextColor(Color.GRAY); text = "Test ${tests.size + 1 + mode} of ${tests.size + 2}: bubble, ${if (hw) "hardware" else "software"} layer" }
        col.addView(st)
        setContentView(col)
        var n = 0
        val puff = object : Runnable {
            override fun run() {
                n++
                for ((idx, pv) in views.withIndex()) if (idx % 3 == 0) {
                    val v = pv.second
                    v.setCounts(9 - (n % 9), 12)
                    v.setPressedNow(true)
                    h.postDelayed({ v.setPressedNow(false) }, 120)
                }
                h.postDelayed(this, 900)
            }
        }
        h.postDelayed({ beginMeasure(); for ((_, v) in views) { v.drawN = 0; v.drawSumUs = 0; v.drawMaxUs = 0 } }, 1000)
        h.postDelayed(puff, 1000)
        h.postDelayed({
            h.removeCallbacks(puff)
            val nat = native()
            val parts = listOf("main", "candy", "aero").joinToString(", ") { name ->
                val vs = views.filter { it.first == name }.map { it.second }
                val nn = vs.sumOf { it.drawN }.coerceAtLeast(1)
                "$name ${vs.sumOf { it.drawSumUs } / nn}/${vs.maxOf { it.drawMaxUs }}us"
            }
            lines += "bubble ${if (hw) "hw" else "sw"} draw avg/max: $parts | $nat"
            bubbles(mode + 1)
        }, 1000L + dur)
    }

    // ---------------------------------------------------------------- results
    private fun results() {
        val wv = try { WebView.getCurrentWebViewPackage()?.versionName } catch (e: Exception) { null }
        val dm = resources.displayMetrics
        val text = buildString {
            append("Exhale perf test 2 (Today = the real app build)\n")
            append("${Build.MANUFACTURER} ${Build.MODEL}, Android ${Build.VERSION.RELEASE} (SDK ${Build.VERSION.SDK_INT}), WebView $wv\n")
            append(String.format(Locale.US, "screen %dx%d, density %.2f, refresh %.0f Hz, cores %d\n", dm.widthPixels, dm.heightPixels, dm.density, refresh, Runtime.getRuntime().availableProcessors()))
            for (l in lines) append(l).append('\n')
        }
        val tv = TextView(this).apply {
            this.text = text; typeface = Typeface.MONOSPACE; textSize = 10f; setTextIsSelectable(true); setPadding(24, 24, 24, 24)
            setTextColor(Color.BLACK)
        }
        val copy = Button(this).apply {
            this.text = "Copy results"
            setOnClickListener {
                (getSystemService(CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Exhale perf test", text))
                Toast.makeText(this@PerfActivity, "Copied. Paste it into your message.", Toast.LENGTH_LONG).show()
            }
        }
        val again = Button(this).apply { this.text = "Run again"; setOnClickListener { start() } }
        val head = TextView(this).apply {
            this.text = "Done. Tap Copy results and paste them into a message. You can uninstall this app afterwards."
            textSize = 15f; setPadding(24, 24, 24, 8); setTextColor(Color.BLACK)
        }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.WHITE)
            fitsSystemWindows = true
            addView(head)
            addView(LinearLayout(this@PerfActivity).apply { addView(copy); addView(again) })
            addView(ScrollView(this@PerfActivity).apply { addView(tv) }, LinearLayout.LayoutParams(-1, 0, 1f))
        })
    }

    override fun onDestroy() {
        h.removeCallbacksAndMessages(null)
        web?.destroy()
        super.onDestroy()
    }
}
