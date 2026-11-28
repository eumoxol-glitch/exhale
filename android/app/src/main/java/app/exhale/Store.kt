package app.exhale

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/** The running session as the web app last reported it. */
data class Sess(val on: Boolean, val t: Long, val n: Int, val limP: Int, val vib: Boolean, val prod: String)

/**
 * Shared between the web app (through the JS bridge) and the bubble.
 * The web app owns the session; the bubble only appends puffs to a queue
 * that the web app folds in the next time it is shown.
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
            on = o.optBoolean("on", false),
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

    @Synchronized
    fun takeQueue(c: Context): String {
        val s = prefs(c).getString("queue", "[]") ?: "[]"
        prefs(c).edit().putString("queue", "[]").commit()
        return s
    }

    /** Puffs so far: what the web app knows plus what the bubble added since. */
    @Synchronized
    fun count(c: Context): Int = session(c).n + queue(c).length()
}
