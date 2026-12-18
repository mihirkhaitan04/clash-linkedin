package com.clashlinkedin.watcher

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.Executors

object StatsSyncWorker {
  private const val TAG = "ClashInSyncWorker"
  private const val ALERT_CHANNEL_ID = "clash_in_sync_alerts"
  private const val ALERT_NOTIFICATION_ID = 4202
  private val executor = Executors.newSingleThreadExecutor()

  fun syncNow(context: Context) {
    val appContext = context.applicationContext
    executor.execute {
      try {
        performSync(appContext)
      } catch (e: Exception) {
        Log.w(TAG, "Background sync failed: ${e.message}")
      }
    }
  }

  private fun performSync(context: Context) {
    val store = PrefsStore(context)
    val rawTag = store.getPlayerTag()
    val rawProxyUrl = store.getProxyUrl()
    if (rawTag.isEmpty() || rawProxyUrl.isEmpty()) return

    val cleanedTag = rawTag.trim().replace(" ", "").uppercase()
    val normalizedTag = if (cleanedTag.startsWith("#")) cleanedTag else "#$cleanedTag"
    val baseUrl = if (rawProxyUrl.startsWith("http://") || rawProxyUrl.startsWith("https://")) {
      rawProxyUrl
    } else {
      "https://$rawProxyUrl"
    }

    val encodedTag = URLEncoder.encode(normalizedTag, "UTF-8")
    val endpoint = "$baseUrl/api/player/$encodedTag?platform=android&fresh=true"
    val connection = (URL(endpoint).openConnection() as HttpURLConnection).apply {
      requestMethod = "GET"
      connectTimeout = 10_000
      readTimeout = 12_000
      setRequestProperty("Accept", "application/json")
      val accessKey = store.getProxyAccessKey()
      if (accessKey.isNotEmpty()) {
        setRequestProperty("x-proxy-key", accessKey)
      }
    }

    val statusCode = connection.responseCode
    if (statusCode !in 200..299) {
      Log.w(TAG, "Proxy returned HTTP $statusCode")
      connection.disconnect()
      return
    }

    val responseBody = connection.inputStream.bufferedReader().use { it.readText() }
    connection.disconnect()

    val nextStats = PlayerStatsData.fromJson(JSONObject(responseBody)) ?: return
    val previousStats = store.getLastStats()
    val changed = TemplateFormatter.hasStatsChanged(previousStats, nextStats)

    if (store.isOnlyNotifyOnChange() && !changed) {
      return
    }

    val (formattedText, delta) =
      TemplateFormatter.renderExperience(store.getTemplate(), nextStats, previousStats)
    val linkedinUrl = store.getLinkedInUrl()

    store.saveLastStats(nextStats)
    store.savePendingSync(formattedText, linkedinUrl)
    postOneTapNotification(context, nextStats, delta, formattedText, linkedinUrl)
  }

  private fun postOneTapNotification(
    context: Context,
    stats: PlayerStatsData,
    delta: Int,
    formattedText: String,
    linkedinUrl: String
  ) {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        ALERT_CHANNEL_ID,
        "Clash-In 1-Tap LinkedIn Updates",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "Notifies when Clash Royale closes with updated trophies, rank, or clan."
      }
      manager.createNotificationChannel(channel)
    }

    val tapIntent = Intent(context, SyncTrampolineActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      putExtra(SyncTrampolineActivity.EXTRA_TEXT, formattedText)
      putExtra(SyncTrampolineActivity.EXTRA_LINKEDIN_URL, linkedinUrl)
    }

    val pendingIntentFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }

    val pendingIntent = PendingIntent.getActivity(
      context,
      ALERT_NOTIFICATION_ID,
      tapIntent,
      pendingIntentFlags
    )

    val deltaLabel = TemplateFormatter.formatDelta(delta)
    val title = "Clash Royale closed ($deltaLabel Trophies • ${stats.trophies})"
    val body = "Tap once to copy Experience & open LinkedIn"

    val smallIcon = if (context.applicationInfo.icon != 0) {
      context.applicationInfo.icon
    } else {
      android.R.drawable.ic_popup_sync
    }

    val notification = NotificationCompat.Builder(context, ALERT_CHANNEL_ID)
      .setSmallIcon(smallIcon)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText("$body\n\n$formattedText"))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)
      .build()

    manager.notify(ALERT_NOTIFICATION_ID, notification)
  }
}
