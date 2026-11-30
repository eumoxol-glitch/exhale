package app.exhale

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.location.Location
import android.location.LocationManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import kotlin.math.roundToInt

class MainActivity : Activity() {

    companion object {
        @Volatile
        var live: MainActivity? = null
        const val HOST = "appassets.androidplatform.net"
        private const val REQ_FILE = 11
        private const val REQ_NOTIF = 12
        private const val REQ_LOC = 13
        const val ACT_SOS = "app.exhale.SOS"
        const val ACT_START = "app.exhale.START"
    }

    /** A launcher shortcut to run once the page has loaded: "sos" or "start". */
    private var pendingShortcut: String? = null
    private var pageReady = false

    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private var fileCb: ValueCallback<Array<Uri>>? = null

    /** Space taken by the status bar, navigation bar and camera cutout, in CSS px, as JSON for the page. */
    @Volatile
    var insetsJson: String = "{\"t\":0,\"r\":0,\"b\":0,\"l\":0}"
        private set

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        live = this

        val loader = WebViewAssetLoader.Builder()
            .setDomain(HOST)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        // Draw edge to edge on every Android version (Android 15+ forces it for apps targeting
        // SDK 35+), and tell the page how much room the system bars take, so the page can pad
        // its header and tab bar itself. See applyInsets().
        WindowCompat.setDecorFitsSystemWindows(window, false)
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.TRANSPARENT
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.TRANSPARENT
        setBarIcons(light = true)

        // Window background while the page loads: --bg the page last reported
        // (the built-in Aero default until then). The launch screen itself uses @color/bg in themes.xml.
        val bg = Store.palette(this).bg
        web = WebView(this)
        web.setBackgroundColor(bg)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            override fun onPageFinished(view: WebView, url: String?) {
                pageReady = true
                pushInsets()
                runShortcut()
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                if (u.host == HOST) return false
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, u))
                } catch (e: Exception) {
                }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams
            ): Boolean {
                fileCb?.onReceiveValue(null)
                fileCb = callback
                return try {
                    @Suppress("DEPRECATION")
                    startActivityForResult(params.createIntent(), REQ_FILE)
                    true
                } catch (e: Exception) {
                    fileCb = null
                    false
                }
            }
        }
        web.addJavascriptInterface(Bridge(this), "ExhaleNative")
        root = FrameLayout(this)
        root.setBackgroundColor(bg)
        root.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets -> applyInsets(v, insets) }
        setContentView(root)
        // A restored activity would replay the shortcut that first opened it, so only take it on a fresh start.
        if (savedInstanceState == null) takeShortcut(intent)
        web.loadUrl("https://$HOST/assets/www/index.html")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        takeShortcut(intent)
        runShortcut()
    }

    /** Launcher shortcuts (res/xml/shortcuts.xml): long-press the icon > Craving SOS or Start session. */
    private fun takeShortcut(i: Intent?) {
        pendingShortcut = when (i?.action) {
            ACT_SOS -> "sos"
            ACT_START -> "start"
            else -> pendingShortcut
        }
    }

    private fun runShortcut() {
        val a = pendingShortcut ?: return
        if (!pageReady || !::web.isInitialized) return
        pendingShortcut = null
        web.evaluateJavascript("window.exhaleShortcut&&window.exhaleShortcut('$a')", null)
    }

    /** The phone switched light / dark (uiMode is handled here, so the activity is not recreated): tell the page. */
    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (::web.isInitialized) web.evaluateJavascript("window.exhaleScheme&&window.exhaleScheme()", null)
    }

    override fun onStart() {
        super.onStart()
        BubbleService.appVisible = true
        BubbleService.refresh()
        syncWeb()
    }

    override fun onStop() {
        BubbleService.appVisible = false
        BubbleService.refresh()
        super.onStop()
    }

    override fun onDestroy() {
        if (live === this) live = null
        web.destroy()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("window.exhaleBack?window.exhaleBack():false") { r ->
            if (r != "true") moveTaskToBack(true)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == REQ_FILE) {
            fileCb?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
            fileCb = null
            return
        }
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
    }

    /**
     * The WebView fills the whole screen, under the status and navigation bars. The page gets
     * the bar sizes as CSS variables (--safe-top, --safe-bottom...) and pads itself. The keyboard
     * is handled here: while it is open the WebView is shortened so focused fields stay visible
     * (adjustResize alone does nothing once the app draws edge to edge).
     * The insets are consumed so the WebView never applies them a second time.
     */
    private fun applyInsets(v: View, insets: WindowInsetsCompat): WindowInsetsCompat {
        val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
        val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
        val imeOpen = insets.isVisible(WindowInsetsCompat.Type.ime()) && ime.bottom > bars.bottom
        v.setPadding(0, 0, 0, if (imeOpen) ime.bottom else 0)
        val d = resources.displayMetrics.density
        fun css(px: Int) = (px / d).roundToInt()
        insetsJson = JSONObject()
            .put("t", css(bars.top))
            .put("r", css(bars.right))
            .put("b", if (imeOpen) 0 else css(bars.bottom))
            .put("l", css(bars.left))
            .toString()
        pushInsets()
        return WindowInsetsCompat.CONSUMED
    }

    private fun pushInsets() {
        if (::web.isInitialized) web.evaluateJavascript("window.exhaleInsets&&window.exhaleInsets($insetsJson)", null)
    }

    /** light = light icons, for a dark page. The page picks this from its --bar-icons token. */
    fun setBarIcons(light: Boolean) {
        val c = WindowInsetsControllerCompat(window, window.decorView)
        c.isAppearanceLightStatusBars = !light
        c.isAppearanceLightNavigationBars = !light
    }

    /** The page sent its colours: recolour what the app draws itself. */
    fun onThemeChanged() {
        runOnUiThread {
            val bg = Store.palette(this).bg
            if (::root.isInitialized) root.setBackgroundColor(bg)
            if (::web.isInitialized) web.setBackgroundColor(bg)
            BubbleService.refresh()
        }
    }

    /** Ask the page to pick up puffs counted on the bubble. */
    fun syncWeb() {
        runOnUiThread {
            if (::web.isInitialized) web.evaluateJavascript("window.exhaleNativeSync&&window.exhaleNativeSync()", null)
        }
    }

    /** Called when the page reports a change to the running session. */
    fun onSessionChanged() {
        val s = Store.session(this)
        if (s.on) {
            if (BubbleService.instance == null) {
                askPermissions()
                try {
                    startForegroundService(Intent(this, BubbleService::class.java))
                } catch (e: Exception) {
                }
            } else {
                BubbleService.refresh()
            }
        } else {
            BubbleService.refresh()
        }
    }

    /**
     * "Use my location" for sunrise and sunset: coarse location only, asked only now, sent to the page rounded to
     * 0.1° (about 10 km) through window.exhaleLocation(lat, lon), or exhaleLocation(null) if it isn't available.
     */
    fun requestLocation() {
        runOnUiThread {
            if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION), REQ_LOC)
            } else readLocation()
        }
    }

    @Suppress("MissingPermission")
    private fun readLocation() {
        val lm = getSystemService(LOCATION_SERVICE) as LocationManager
        val known = listOf(LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER, LocationManager.GPS_PROVIDER)
            .mapNotNull { p -> try { lm.getLastKnownLocation(p) } catch (e: Exception) { null } }
            .maxByOrNull { it.time }
        if (known != null) { sendLocation(known); return }
        if (Build.VERSION.SDK_INT >= 30 && lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
            try {
                lm.getCurrentLocation(LocationManager.NETWORK_PROVIDER, null, mainExecutor) { sendLocation(it) }
                return
            } catch (e: Exception) {
            }
        }
        sendLocation(null)
    }

    private fun sendLocation(l: Location?) {
        val js = if (l == null) "null" else "%.1f,%.1f".format(java.util.Locale.ROOT, l.latitude, l.longitude)
        if (::web.isInitialized) web.evaluateJavascript("window.exhaleLocation&&window.exhaleLocation($js)", null)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_LOC) {
            if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) readLocation() else sendLocation(null)
        }
    }

    private fun askPermissions() {
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIF)
        }
        if (!Settings.canDrawOverlays(this) && !Store.prefs(this).getBoolean("noAskOverlay", false)) {
            AlertDialog.Builder(this)
                .setTitle("Puff bubble")
                .setMessage("To keep the puff counter floating over other apps, Exhale needs \"Display over other apps\". On the next screen, turn the switch on, then come back.")
                .setPositiveButton("Open settings") { _, _ -> openOverlaySettings() }
                .setNegativeButton("Not now", null)
                .setNeutralButton("Don't ask again") { _, _ ->
                    Store.prefs(this).edit().putBoolean("noAskOverlay", true).apply()
                }
                .show()
        }
    }

    fun openOverlaySettings() {
        try {
            startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
        } catch (e: Exception) {
        }
    }

    fun openAppSettings() {
        try {
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        } catch (e: Exception) {
        }
    }

    fun saveDownload(name: String, text: String): Boolean = try {
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, name)
            put(MediaStore.Downloads.MIME_TYPE, "application/json")
        }
        val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)!!
        contentResolver.openOutputStream(uri)!!.use { it.write(text.toByteArray()) }
        true
    } catch (e: Exception) {
        false
    }

    fun haptic(kind: String) {
        val c = when (kind) {
            "confirm" -> if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY
            "reject" -> if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.REJECT else HapticFeedbackConstants.LONG_PRESS
            "long" -> HapticFeedbackConstants.LONG_PRESS
            else -> HapticFeedbackConstants.KEYBOARD_TAP
        }
        web.performHapticFeedback(c)
    }

    fun versionName(): String = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: ""
    } catch (e: Exception) {
        ""
    }
}

/** What the web page can call, as window.ExhaleNative. */
class Bridge(private val a: MainActivity) {
    @JavascriptInterface
    fun session(json: String) {
        Store.setSession(a, json)
        a.runOnUiThread { a.onSessionChanged() }
    }

    @JavascriptInterface
    fun takeQueue(): String = Store.takeQueue(a)

    @JavascriptInterface
    fun saveFile(name: String, text: String): Boolean = a.saveDownload(name, text)

    @JavascriptInterface
    fun canOverlay(): Boolean = Settings.canDrawOverlays(a)

    @JavascriptInterface
    fun openOverlaySettings() {
        a.runOnUiThread { a.openOverlaySettings() }
    }

    @JavascriptInterface
    fun openAppSettings() {
        a.runOnUiThread { a.openAppSettings() }
    }

    @JavascriptInterface
    fun version(): String = a.versionName()

    /** System bar sizes in CSS px: {"t":..,"r":..,"b":..,"l":..}. Also pushed to window.exhaleInsets on change. */
    @JavascriptInterface
    fun insets(): String = a.insetsJson

    /**
     * Colours of the look for the bubble, as {"theme":"aero","colors":{"calm":"#AARRGGBB",...}}.
     * The page sends it at startup. See BubblePalette for the keys.
     */
    @JavascriptInterface
    fun theme(json: String) {
        Store.setTheme(a, json)
        a.onThemeChanged()
    }

    /** Coarse location for sunrise and sunset, only when the user asks; the answer comes to window.exhaleLocation. */
    @JavascriptInterface
    fun requestLocation() = a.requestLocation()

    /** True when the phone is in dark mode. Not used for Auto any more (Auto follows sunrise and sunset). */
    @JavascriptInterface
    fun nightMode(): Boolean =
        (a.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    /** True when Android's animations are off (Developer options or Accessibility, "Remove animations"). */
    @JavascriptInterface
    fun reducedMotion(): Boolean =
        Settings.Global.getFloat(a.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f

    /**
     * A short system haptic on the page: "tap", "confirm", "reject" or "long". Uses the phone's own haptic
     * settings (off if the user turned touch feedback off), needs no permission and costs nothing.
     */
    @JavascriptInterface
    fun haptic(kind: String) {
        a.runOnUiThread { a.haptic(kind) }
    }

    /** "light" for light status and navigation bar icons (dark page), "dark" for dark icons. */
    @JavascriptInterface
    fun barIcons(style: String) {
        a.runOnUiThread { a.setBarIcons(style != "dark") }
    }
}
