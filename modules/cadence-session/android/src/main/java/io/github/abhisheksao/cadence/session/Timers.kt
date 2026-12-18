package io.github.abhisheksao.cadence.session

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import java.util.concurrent.ConcurrentHashMap

/**
 * Timers for JS that keep running in the background. React Native's own need a headless task for
 * that, and then check for due timers on every display frame, which costs a lot of power.
 */
internal class Timers(private val onFire: (id: Int) -> Unit) {
  private val handler = Handler(Looper.getMainLooper())
  private val running = ConcurrentHashMap<Int, Runnable>()

  fun start(id: Int, ms: Long, repeat: Boolean) {
    val interval = ms.coerceAtLeast(if (repeat) 1 else 0)
    var due = SystemClock.uptimeMillis() + interval
    val timer = object : Runnable {
      override fun run() {
        if (running[id] !== this) return
        if (repeat) {
          due += interval
          // After a gap (the process was frozen), go on from now instead of catching up.
          val now = SystemClock.uptimeMillis()
          if (due <= now) due = now + interval
          handler.postAtTime(this, due)
        } else {
          running.remove(id)
        }
        onFire(id)
      }
    }
    running[id] = timer
    handler.postAtTime(timer, due)
  }

  fun cancel(id: Int) {
    running.remove(id)?.let { handler.removeCallbacks(it) }
  }

  fun cancelAll() {
    running.clear()
    handler.removeCallbacksAndMessages(null)
  }
}
