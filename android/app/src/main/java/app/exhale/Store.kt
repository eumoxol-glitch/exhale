package app.exhale

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max

/** The running session as the web app last reported it. */
data class Sess(val on: Boolean, val t: Long, val n: Int, val limP: Int, val vib: Boolean, val prod: String)

/**
 * Shared between the web app (through the JS bridge) and the bubble.
 * The web app owns the session; the bubble and the session notification only append
 * to a queue that the web app folds in the next time it runs (nativeSync in index.html):
 * {"op":"puff","t","d"}, {"op":"undo","t"} (remove the latest puff), {"op":"end","t"}.
 */
object Store {
    fun prefs(c: Context): SharedPreferences =
        c.applicationContext.getSharedPreferences("bridge", Context.MODE_PRIVATE)

    @Synchronized
    fun setSession(c: Context, json: String) {
        prefs(c).edit().putString("session", json).commit()
    }

    @Synchronized
    fun session(c: Context): Sess {
        val o = try {
            JSONObject(prefs(c).getString("session", null) ?: "{}")
        } catch (e: Exception) {
            JSONObject()
        }
        return Sess(
            on = o.optBoolean("on", false) && !endQueued(c),
            t = o.optLong("t", 0L),
            n = o.optInt("n", 0),
            limP = o.optInt("limP", 12).coerceAtLeast(1),
            vib = o.optBoolean("vib", true),
            prod = o.optString("prod", "")
        )
    }

    @Synchronized
    private fun queue(c: Context): JSONArray = try {
        JSONArray(prefs(c).getString("queue", "[]") ?: "[]")
    } catch (e: Exception) {
        JSONArray()
    }

    @Synchronized
    fun addPuff(c: Context, durationMs: Long) {
        val q = queue(c)
        q.put(JSONObject().put("op", "puff").put("t", System.currentTimeMillis()).put("d", durationMs))
        prefs(c).edit().putString("queue", q.toString()).commit()
    }

    /** Undo the latest puff: drop it from the queue if it is still there, else queue an undo for the web app. */
    @Synchronized
    fun undoPuff(c: Context): Boolean {
        if (count(c) <= 0) return false
        val q = queue(c)
        val last = q.length() - 1
        if (last >= 0 && q.optJSONObject(last)?.optString("op") == "puff") q.remove(last)
        else q.put(JSONObject().put("op", "undo").put("t", System.currentTimeMillis()))
        prefs(c).edit().putString("queue", q.toString()).commit()
        return true
    }

    /** End the session now. The web app logs it when it next syncs; until then the session counts as off here. */
    @Synchronized
    fun endSession(c: Context) {
        if (endQueued(c)) return
        val q = queue(c)
        q.put(JSONObject().put("op", "end").put("t", System.currentTimeMillis()))
        prefs(c).edit().putString("queue", q.toString()).commit()
    }

    @Synchronized
    private fun endQueued(c: Context): Boolean {
        val q = queue(c)
        for (i in 0 until q.length()) if (q.optJSONObject(i)?.optString("op") == "end") return true
        return false
    }

    @Synchronized
    fun takeQueue(c: Context): String {
        val s = prefs(c).getString("queue", "[]") ?: "[]"
        prefs(c).edit().putString("queue", "[]").commit()
        return s
    }

    /** The look's colours from the page (see BubblePalette). Kept as the page sent them, parsed once. */
    @Synchronized
    fun setTheme(c: Context, json: String) {
        if (json.length > 8192 || json == prefs(c).getString("theme", null)) return
        prefs(c).edit().putString("theme", json).commit()
        cachedPalette = null
    }

    private var cachedPalette: BubblePalette? = null

    /** The look's colours, or the built-in defaults if the page never sent any (or an older version sent another look's). */
    @Synchronized
    fun palette(c: Context): BubblePalette =
        cachedPalette ?: BubblePalette.fromJson(prefs(c).getString("theme", null)).also { cachedPalette = it }

    /** Puffs so far: what the web app knows plus what the bubble and notification added or undid since. */
    @Synchronized
    fun count(c: Context): Int {
        val q = queue(c)
        var n = session(c).n
        for (i in 0 until q.length()) when (q.optJSONObject(i)?.optString("op")) {
            "puff" -> n++
            "undo" -> n = max(0, n - 1)
        }
        return n
    }
}
