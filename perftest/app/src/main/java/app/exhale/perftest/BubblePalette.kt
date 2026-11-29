package app.exhale.perftest

import android.graphics.Color
import org.json.JSONObject

/**
 * Colours of the floating bubble, the drag-to-hide target, the session notification and the
 * window behind the page while it loads. Values are ARGB.
 *
 * The page sends the active theme's colours through ExhaleNative.theme() (see bubblePalette()
 * in index.html), as {"theme":"main","colors":{"calm":"#FF8FD6CF",...}}. Every key is optional:
 * a missing or unreadable colour falls back to DEFAULT, which matches the page's main theme,
 * so the bubble works before the page has ever sent a palette, and with older pages.
 */
data class BubblePalette(
    val theme: String,
    val calm: Int,       // --calm: rim while plenty of puffs are left, "drawing" label
    val accent: Int,     // --accent: rim when 20% or less is left; notification tint
    val alert: Int,      // --alert: rim at the limit
    val ink: Int,        // --ink: number, X on the drag target
    val inkMuted: Int,   // --ink-muted: "left" label
    val alertInk: Int,   // --alert-ink: number once over the limit
    val alertSoft: Int,  // --alert-soft: label once over the limit
    val onCalm: Int,     // --on-calm: seconds while holding
    val track: Int,      // --bubble-track: rim background
    val body1: Int,      // --gauge-body-1: body gradient, centre
    val body2: Int,      // --gauge-body-2: body gradient, edge
    val done1: Int,      // --gauge-done-1: body at the limit, centre
    val done2: Int,      // --gauge-done-2: body at the limit, edge
    val hold1: Int,      // --bubble-hold-1: body while holding, centre
    val hold2: Int,      // --bubble-hold-2: body while holding, edge
    val shadow: Int,     // --bubble-shadow: soft shadow under the bubble
    val trash: Int,      // --bubble-trash: drag target at rest
    val trashHot: Int,   // --bubble-trash-hot: drag target with the bubble over it
    val bg: Int,         // --bg: window background while the page loads
) {
    companion object {
        val DEFAULT = BubblePalette(
            theme = "main",
            calm = 0xFF8FD6CF.toInt(),
            accent = 0xFFFFB38A.toInt(),
            alert = 0xFFFF6F6F.toInt(),
            ink = 0xFFF2EEE8.toInt(),
            inkMuted = 0xFF9AA1A8.toInt(),
            alertInk = 0xFFFFB3B3.toInt(),
            alertSoft = 0xFFFF9D9D.toInt(),
            onCalm = 0xFFDFF6F3.toInt(),
            track = 0xFF2A3036.toInt(),
            body1 = 0xFF2F3A3C.toInt(),
            body2 = 0xFF1A1F22.toInt(),
            done1 = 0xFF4A2624.toInt(),
            done2 = 0xFF2A1716.toInt(),
            hold1 = 0xFF2C4A47.toInt(),
            hold2 = 0xFF1D3533.toInt(),
            shadow = 0x99000000.toInt(),
            trash = 0xCC1F2327.toInt(),
            trashHot = 0xEEFF6F6F.toInt(),
            bg = 0xFF0F1113.toInt(),
        )

        /** Never throws: bad JSON gives DEFAULT, a bad colour gives that colour's default. */
        fun fromJson(json: String?): BubblePalette {
            if (json.isNullOrBlank()) return DEFAULT
            val o = try {
                JSONObject(json)
            } catch (e: Exception) {
                return DEFAULT
            }
            val c = o.optJSONObject("colors") ?: JSONObject()
            fun col(key: String, def: Int): Int {
                val s = c.optString(key, "")
                if (s.isEmpty()) return def
                return try {
                    Color.parseColor(s)
                } catch (e: Exception) {
                    def
                }
            }
            val d = DEFAULT
            return BubblePalette(
                theme = o.optString("theme", d.theme).take(32),
                calm = col("calm", d.calm),
                accent = col("accent", d.accent),
                alert = col("alert", d.alert),
                ink = col("ink", d.ink),
                inkMuted = col("inkMuted", d.inkMuted),
                alertInk = col("alertInk", d.alertInk),
                alertSoft = col("alertSoft", d.alertSoft),
                onCalm = col("onCalm", d.onCalm),
                track = col("track", d.track),
                body1 = col("body1", d.body1),
                body2 = col("body2", d.body2),
                done1 = col("done1", d.done1),
                done2 = col("done2", d.done2),
                hold1 = col("hold1", d.hold1),
                hold2 = col("hold2", d.hold2),
                shadow = col("shadow", d.shadow),
                trash = col("trash", d.trash),
                trashHot = col("trashHot", d.trashHot),
                bg = col("bg", d.bg),
            )
        }
    }
}
