package io.github.abhisheksao.cadence.session

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat

object SessionNotification {
  const val CHANNEL_ID = "cadence-session"
  private const val CHANNEL_NAME = "Cadence Session"
  private const val CHANNEL_DESCRIPTION = "Ongoing Cadence session"
  private const val OLD_CHANNEL_ID = "RN_BACKGROUND_ACTIONS_CHANNEL"
  private const val BRAND_COLOR = 0xFFFF7A45.toInt()
  private const val REQUEST_CODE_PAUSE_RESUME = 101
  private const val REQUEST_CODE_SKIP = 102
  private const val REQUEST_CODE_DONE = 103
  private const val REQUEST_CODE_MUTE = 104
  private const val REQUEST_CODE_UNMUTE = 105

  fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        ?: return

      // Delete the old background actions channel once so it does not linger
      try {
        notificationManager.deleteNotificationChannel(OLD_CHANNEL_ID)
      } catch (_: Exception) {}

      val channel = NotificationChannel(
        CHANNEL_ID,
        CHANNEL_NAME,
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = CHANNEL_DESCRIPTION
        setSound(null, null)
        enableVibration(false)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
      notificationManager.createNotificationChannel(channel)
    }
  }

  fun buildNotification(
    context: Context,
    sessionId: String,
    title: String,
    text: String,
    route: String,
    timerKind: String? = null,
    timerMs: Long? = null,
    paused: Boolean = false,
    action: String = "skip",
    muted: Boolean? = null
  ): Notification {
    ensureChannel(context)

    val cleanRoute = route.removePrefix("/")
    val deepLinkUri = Uri.parse("cadence://$cleanRoute")
    val contentIntent = Intent(Intent.ACTION_VIEW, deepLinkUri).apply {
      setPackage(context.packageName)
    }
    val pendingContentIntent = PendingIntent.getActivity(
      context,
      0,
      contentIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val iconId = context.resources.getIdentifier("ic_launcher", "mipmap", context.packageName).let {
      if (it != 0) it else android.R.drawable.ic_dialog_info
    }

    val builder = NotificationCompat.Builder(context, CHANNEL_ID)
      .setContentTitle(title)
      .setContentText(text)
      .setSmallIcon(iconId)
      .setColor(BRAND_COLOR)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setContentIntent(pendingContentIntent)

    if (!paused && timerKind == "countdown" && timerMs != null && timerMs > 0) {
      builder.setShowWhen(true)
      builder.setUsesChronometer(true)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        builder.setChronometerCountDown(true)
      }
      builder.setWhen(System.currentTimeMillis() + timerMs)
    } else if (!paused && timerKind == "elapsed" && timerMs != null && timerMs >= 0) {
      builder.setShowWhen(true)
      builder.setUsesChronometer(true)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        builder.setChronometerCountDown(false)
      }
      builder.setWhen(System.currentTimeMillis() - timerMs)
    } else {
      builder.setShowWhen(false)
      builder.setUsesChronometer(false)
    }

    // Action 1: Pause or Resume
    val pauseResumeActionName = if (paused) "resume" else "pause"
    val pauseResumeIntent = Intent(context, ActionReceiver::class.java).apply {
      setAction("io.github.abhisheksao.cadence.session.ACTION_${pauseResumeActionName.uppercase()}")
      putExtra("sessionId", sessionId)
      putExtra("action", pauseResumeActionName)
    }
    val pendingPauseResume = PendingIntent.getBroadcast(
      context,
      REQUEST_CODE_PAUSE_RESUME,
      pauseResumeIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val pauseResumeAction = NotificationCompat.Action.Builder(
      if (paused) android.R.drawable.ic_media_play else android.R.drawable.ic_media_pause,
      if (paused) "Resume" else "Pause",
      pendingPauseResume
    ).build()
    builder.addAction(pauseResumeAction)

    // Action 2: Skip or Done
    val isDone = action == "done"
    val secondActionName = if (isDone) "done" else "skip"
    val secondIntent = Intent(context, ActionReceiver::class.java).apply {
      setAction("io.github.abhisheksao.cadence.session.ACTION_${secondActionName.uppercase()}")
      putExtra("sessionId", sessionId)
      putExtra("action", secondActionName)
    }
    val pendingSecond = PendingIntent.getBroadcast(
      context,
      if (isDone) REQUEST_CODE_DONE else REQUEST_CODE_SKIP,
      secondIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val secondAction = NotificationCompat.Action.Builder(
      if (isDone) android.R.drawable.checkbox_on_background else android.R.drawable.ic_media_next,
      if (isDone) "Done" else "Skip",
      pendingSecond
    ).build()
    builder.addAction(secondAction)

    // Action 3: optional Mute or Unmute
    if (muted != null) {
      val muteActionName = if (muted) "unmute" else "mute"
      val muteIntent = Intent(context, ActionReceiver::class.java).apply {
        setAction("io.github.abhisheksao.cadence.session.ACTION_${muteActionName.uppercase()}")
        putExtra("sessionId", sessionId)
        putExtra("action", muteActionName)
      }
      val pendingMute = PendingIntent.getBroadcast(
        context,
        if (muted) REQUEST_CODE_UNMUTE else REQUEST_CODE_MUTE,
        muteIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      val muteAction = NotificationCompat.Action.Builder(
        if (muted) android.R.drawable.ic_lock_silent_mode_off else android.R.drawable.ic_lock_silent_mode,
        if (muted) "Unmute" else "Mute",
        pendingMute
      ).build()
      builder.addAction(muteAction)
    }

    return builder.build()
  }
}
