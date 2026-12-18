package com.clashlinkedin.watcher

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Toast

/**
 * Brief foreground activity so Android 10+ allows writing to the system clipboard on 1-tap.
 */
class SyncTrampolineActivity : Activity() {
  private var handled = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (!hasFocus || handled) return
    handled = true

    val store = PrefsStore(this)
    val textToCopy = intent?.getStringExtra(EXTRA_TEXT)?.takeIf { it.isNotBlank() }
      ?: store.getPendingSyncText()
    val linkedinUrl = TemplateFormatter.sanitizeLinkedInUrl(
      intent?.getStringExtra(EXTRA_LINKEDIN_URL) ?: store.getPendingLinkedinUrl()
    )

    if (textToCopy.isNotBlank()) {
      val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
      clipboard.setPrimaryClip(ClipData.newPlainText("Clash-In Experience", textToCopy))
      Toast.makeText(
        this,
        "Copied CR stats! Paste into LinkedIn Experience",
        Toast.LENGTH_LONG
      ).show()
    }

    try {
      val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse(linkedinUrl)).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      startActivity(openIntent)
    } catch (_: Exception) {
      Toast.makeText(this, "Stats copied! Open LinkedIn to paste.", Toast.LENGTH_LONG).show()
    } finally {
      finish()
    }
  }

  companion object {
    const val EXTRA_TEXT = "extra_sync_text"
    const val EXTRA_LINKEDIN_URL = "extra_linkedin_url"
  }
}
