package com.clashlinkedin.watcher

import android.content.Context
import org.json.JSONObject
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class PlayerStatsData(
  val tag: String,
  val name: String,
  val trophies: Int,
  val bestTrophies: Int,
  val rank: String,
  val league: String,
  val arena: String,
  val clan: String,
  val clanRole: String,
  val fetchedAt: String
) {
  fun toJson(): JSONObject = JSONObject().apply {
    put("tag", tag)
    put("name", name)
    put("trophies", trophies)
    put("bestTrophies", bestTrophies)
    put("rank", rank)
    put("league", league)
    put("arena", arena)
    put("clan", clan)
    put("clanRole", clanRole)
    put("fetchedAt", fetchedAt)
  }

  companion object {
    fun fromJson(obj: JSONObject?): PlayerStatsData? {
      if (obj == null || !obj.has("trophies")) return null
      return PlayerStatsData(
        tag = obj.optString("tag", ""),
        name = obj.optString("name", "Player"),
        trophies = obj.optInt("trophies", 0),
        bestTrophies = obj.optInt("bestTrophies", obj.optInt("trophies", 0)),
        rank = obj.optString("rank", ""),
        league = obj.optString("league", ""),
        arena = obj.optString("arena", "Arena"),
        clan = obj.optString("clan", "No Clan"),
        clanRole = obj.optString("clanRole", "Free Agent"),
        fetchedAt = obj.optString("fetchedAt", "")
      )
    }
  }
}

object TemplateFormatter {
  private const val DEFAULT_LINKEDIN_URL = "https://www.linkedin.com/in/me/details/experience/"
  private const val DEFAULT_TEMPLATE =
    "Clash Royale Strategist | {trophies} Trophies ({delta}) • {rank} • {role} at {clan}"

  fun formatDelta(delta: Int): String {
    return when {
      delta > 0 -> "+$delta"
      else -> delta.toString()
    }
  }

  fun hasStatsChanged(previous: PlayerStatsData?, next: PlayerStatsData): Boolean {
    if (previous == null) return true
    return previous.trophies != next.trophies ||
      previous.rank != next.rank ||
      previous.clan != next.clan ||
      previous.clanRole != next.clanRole
  }

  fun renderExperience(
    template: String,
    stats: PlayerStatsData,
    previous: PlayerStatsData?
  ): Pair<String, Int> {
    val delta = if (previous != null) stats.trophies - previous.trophies else 0
    val numberFmt = NumberFormat.getNumberInstance(Locale.US)
    val activeTemplate = template.trim().ifEmpty { DEFAULT_TEMPLATE }
    val updatedText = SimpleDateFormat("MMM d, h:mm a", Locale.US).format(Date())

    val replacements = mapOf(
      "{trophies}" to numberFmt.format(stats.trophies),
      "{best_trophies}" to numberFmt.format(stats.bestTrophies),
      "{delta}" to formatDelta(delta),
      "{rank}" to stats.rank.ifEmpty { stats.arena },
      "{league}" to stats.league.ifEmpty { stats.arena },
      "{arena}" to stats.arena.ifEmpty { "Arena" },
      "{clan}" to stats.clan.ifEmpty { "No Clan" },
      "{role}" to stats.clanRole.ifEmpty { "Free Agent" },
      "{tag}" to stats.tag,
      "{updated_at}" to updatedText
    )

    var output = activeTemplate
    for ((token, value) in replacements) {
      output = output.replace(token, value)
    }
    return Pair(output, delta)
  }

  fun sanitizeLinkedInUrl(rawUrl: String?): String {
    val trimmed = rawUrl?.trim().orEmpty()
    if (trimmed.startsWith("https://www.linkedin.com/", ignoreCase = true) ||
      trimmed.startsWith("https://linkedin.com/", ignoreCase = true) ||
      trimmed.startsWith("linkedin://", ignoreCase = true)
    ) {
      return trimmed
    }
    return DEFAULT_LINKEDIN_URL
  }
}

class PrefsStore(context: Context) {
  private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun saveConfigJson(jsonString: String) {
    val obj = JSONObject(jsonString)
    prefs.edit().apply {
      putString("playerTag", obj.optString("playerTag", ""))
      putString("proxyUrl", obj.optString("proxyUrl", ""))
      putString("proxyAccessKey", obj.optString("proxyAccessKey", ""))
      putString("linkedinUrl", obj.optString("linkedinUrl", ""))
      putString("template", obj.optString("template", ""))
      putBoolean("autoWatchEnabled", obj.optBoolean("autoWatchEnabled", false))
      putInt("cooldownSeconds", obj.optInt("cooldownSeconds", 20))
      putBoolean("onlyNotifyOnChange", obj.optBoolean("onlyNotifyOnChange", true))
      val lastStats = obj.optJSONObject("lastStats")
      if (lastStats != null) {
        putString("lastStatsJson", lastStats.toString())
      }
      apply()
    }
  }

  fun getPlayerTag(): String = prefs.getString("playerTag", "").orEmpty().trim()
  fun getProxyUrl(): String = prefs.getString("proxyUrl", "").orEmpty().trim().trimEnd('/')
  fun getProxyAccessKey(): String = prefs.getString("proxyAccessKey", "").orEmpty().trim()
  fun getLinkedInUrl(): String = TemplateFormatter.sanitizeLinkedInUrl(prefs.getString("linkedinUrl", ""))
  fun getTemplate(): String = prefs.getString("template", "").orEmpty()
  fun isAutoWatchEnabled(): Boolean = prefs.getBoolean("autoWatchEnabled", false)
  fun setAutoWatchEnabled(enabled: Boolean) {
    prefs.edit().putBoolean("autoWatchEnabled", enabled).apply()
  }

  fun getCooldownMs(): Long {
    val secs = prefs.getInt("cooldownSeconds", 20).coerceAtLeast(5)
    return secs * 1000L
  }

  fun isOnlyNotifyOnChange(): Boolean = prefs.getBoolean("onlyNotifyOnChange", true)

  fun getLastStats(): PlayerStatsData? {
    val raw = prefs.getString("lastStatsJson", null) ?: return null
    return try {
      PlayerStatsData.fromJson(JSONObject(raw))
    } catch (_: Exception) {
      null
    }
  }

  fun saveLastStats(stats: PlayerStatsData) {
    prefs.edit().putString("lastStatsJson", stats.toJson().toString()).apply()
  }

  fun getLastExitTriggerAt(): Long = prefs.getLong("lastExitTriggerAt", 0L)
  fun setLastExitTriggerAt(ts: Long) {
    prefs.edit().putLong("lastExitTriggerAt", ts).apply()
  }

  fun savePendingSync(text: String, linkedinUrl: String) {
    prefs.edit()
      .putString("pendingSyncText", text)
      .putString("pendingLinkedinUrl", linkedinUrl)
      .apply()
  }

  fun getPendingSyncText(): String = prefs.getString("pendingSyncText", "").orEmpty()
  fun getPendingLinkedinUrl(): String =
    TemplateFormatter.sanitizeLinkedInUrl(prefs.getString("pendingLinkedinUrl", ""))

  companion object {
    private const val PREFS_NAME = "clash_in_watcher_prefs"
  }
}
