package app.exhale

import android.graphics.Color
import org.json.JSONObject

/**
 * Colours of the floating bubble, the drag-to-hide target, the session notification and the
 * window behind the page while it loads. Values are ARGB.
 *
 * The page sends the look's colours through ExhaleNative.theme() (see bubblePalette() in index.html),
 * as {"theme":"aero","scheme":"light","colors":{"calm":"#FF1A9E6E",...}} (scheme: light or dark). Every key is optional: a missing or
 * unreadable colour falls back to DEFAULT, which matches the page's Frutiger Aero tokens,
 * so the bubble works before the page has ever sent a palette, and with older pages.
 */
data class BubblePalette(
    val theme: String,
    val night: Boolean = false, // the page's scheme is dark (Aero night); BubbleView gets a night palette with round 5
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
        /** The Frutiger Aero tokens in index.html (:root). */
        val DEFAULT = BubblePalette(
            theme = "aero",
            calm = 0xFF1A9E6E.toInt(),
            accent = 0xFF5FB800.toInt(),
            alert = 0xFFE0533D.toInt(),
            ink = 0xFF06343A.toInt(),
            inkMuted = 0xFF2F5D5C.toInt(),
            alertInk = 0xFF9E2A18.toInt(),
            alertSoft = 0xFFC0402C.toInt(),
            onCalm = 0xFF08341F.toInt(),
            track = 0xFFB4DCEE.toInt(),
            body1 = 0xFFE9FFF6.toInt(),
            body2 = 0xFF5FD47A.toInt(),
            done1 = 0xFFFDE3DC.toInt(),
            done2 = 0xFFF3B9AA.toInt(),
            hold1 = 0xFFEAFFD8.toInt(),
            hold2 = 0xFF8FDCB4.toInt(),
            shadow = 0x40003030.toInt(),
            trash = 0xCC0F4C6E.toInt(),
            trashHot = 0xEEE0533D.toInt(),
            bg = 0xFF063A46.toInt(),
        )

        /** Never throws: bad JSON gives DEFAULT, a bad colour gives that colour's default. */
        fun fromJson(json: String?): BubblePalette {
            if (json.isNullOrBlank()) return DEFAULT
            val o = try {
                JSONObject(json)
            } catch (e: Exception) {
                return DEFAULT
            }
            // Dark and Candy Gloss were removed: a palette saved by an older version is ignored
            if (o.optString("theme", "") != "aero") return DEFAULT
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
                theme = d.theme,
                night = o.optString("scheme", "light") == "dark",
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
