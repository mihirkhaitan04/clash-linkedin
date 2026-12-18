package com.clashlinkedin.watcher

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat

class ClashWatcherService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var lastEventQueryTime = 0L
  private var inClashRoyale = false
  private var sessionStartedAt = 0L

  private val pollRunnable = object : Runnable {
    override fun run() {
      try {
        if (isRunning) {
          checkUsageEvents()
        }
      } finally {
        if (isRunning) {
          handler.postDelayed(this, POLL_INTERVAL_MS)
        }
      }
    }
  }

  override fun onCreate() {
    super.onCreate()
    isRunning = true
    lastEventQueryTime = System.currentTimeMillis() - 5_000L
    startForegroundWithNotification()
    handler.post(pollRunnable)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    return START_STICKY
  }

  override fun onDestroy() {
    isRunning = false
    handler.removeCallbacks(pollRunnable)
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun startForegroundWithNotification() {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        STATUS_CHANNEL_ID,
        "Clash-In Background Watcher",
        NotificationManager.IMPORTANCE_MIN
      ).apply {
        description = "Keeps Clash-In ready to detect when Clash Royale closes."
        setShowBadge(false)
      }
      manager.createNotificationChannel(channel)
    }

    val smallIcon = if (applicationInfo.icon != 0) {
      applicationInfo.icon
    } else {
      android.R.drawable.ic_popup_sync
    }

    val notification: Notification = NotificationCompat.Builder(this, STATUS_CHANNEL_ID)
      .setSmallIcon(smallIcon)
      .setContentTitle("Clash-In Auto-Watch active")
      .setContentText("Waiting for Clash Royale session to finish")
      .setOngoing(true)
      .setPriority(NotificationCompat.PRIORITY_MIN)
      .build()

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(
        STATUS_NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
      )
    } else {
      startForeground(STATUS_NOTIFICATION_ID, notification)
    }
  }

  private fun checkUsageEvents() {
    val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
    if (!powerManager.isInteractive) return

    val usageStatsManager = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val now = System.currentTimeMillis()
    val start = (lastEventQueryTime - 1_000L).coerceAtLeast(now - 60_000L)
    val events = usageStatsManager.queryEvents(start, now) ?: return
    val event = UsageEvents.Event()

    var sawExit = false
    while (events.getNextEvent(event)) {
      val type = event.eventType
      val pkg = event.packageName ?: continue

      val isResumed = type == UsageEvents.Event.ACTIVITY_RESUMED ||
        type == UsageEvents.Event.MOVE_TO_FOREGROUND
      val isPaused = type == UsageEvents.Event.ACTIVITY_PAUSED ||
        type == UsageEvents.Event.MOVE_TO_BACKGROUND

      if (pkg == CLASH_ROYALE_PACKAGE && isResumed) {
        inClashRoyale = true
        sessionStartedAt = event.timeStamp
      } else if (pkg == CLASH_ROYALE_PACKAGE && isPaused && inClashRoyale) {
        val duration = event.timeStamp - sessionStartedAt
        if (duration >= MIN_SESSION_MS) {
          sawExit = true
        }
        inClashRoyale = false
      } else if (pkg != CLASH_ROYALE_PACKAGE && isResumed && inClashRoyale) {
        val duration = event.timeStamp - sessionStartedAt
        if (duration >= MIN_SESSION_MS) {
          sawExit = true
        }
        inClashRoyale = false
      }
    }

    lastEventQueryTime = now

    if (sawExit) {
      val store = PrefsStore(this)
      val cooldownMs = store.getCooldownMs()
      val elapsed = now - store.getLastExitTriggerAt()
      if (elapsed >= cooldownMs) {
        store.setLastExitTriggerAt(now)
        StatsSyncWorker.syncNow(this)
      }
    }
  }

  companion object {
    const val CLASH_ROYALE_PACKAGE = "com.supercell.clashroyale"
    private const val STATUS_CHANNEL_ID = "clash_in_watcher_status"
    private const val STATUS_NOTIFICATION_ID = 4201
    private const val POLL_INTERVAL_MS = 4_000L
    private const val MIN_SESSION_MS = 5_000L

    @Volatile
    var isRunning: Boolean = false
      private set
  }
}
