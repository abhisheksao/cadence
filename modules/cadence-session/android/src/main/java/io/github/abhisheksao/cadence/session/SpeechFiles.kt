package io.github.abhisheksao.cadence.session

import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.io.File
import java.util.Locale
import java.util.UUID

/**
 * Writes phrases to sound files with the phone's own voice engine, so they can be played on time
 * (spec 007, TN8). Any failure gives null, and the phrase is spoken live instead. Files get random
 * names because phrases can contain the user's task names.
 */
class SpeechFiles(private val context: Context) {
  private class Request(val text: String, val file: File, val resolve: (String?) -> Unit)

  private val dir = File(context.cacheDir, "speech")
  private val requests = mutableMapOf<String, Request>()
  private var tts: TextToSpeech? = null
  private var ready = false

  private val listener = object : UtteranceProgressListener() {
    override fun onStart(utteranceId: String) {}

    override fun onDone(utteranceId: String) = finish(utteranceId, true)

    @Deprecated("Deprecated in Java")
    override fun onError(utteranceId: String) = finish(utteranceId, false)

    override fun onError(utteranceId: String, errorCode: Int) = finish(utteranceId, false)

    override fun onStop(utteranceId: String, interrupted: Boolean) = finish(utteranceId, false)
  }

  @Synchronized
  fun synthesize(text: String, resolve: (String?) -> Unit) {
    dir.mkdirs()
    val id = UUID.randomUUID().toString()
    requests[id] = Request(text, File(dir, "$id.wav"), resolve)
    if (ready) {
      send(id)
    } else if (tts == null) {
      // Requests made until the engine is bound are sent from onInit.
      // A failure can be reported before the constructor returns; then there is no engine to keep.
      var failed = false
      val engine = TextToSpeech(context) { status ->
        if (status != TextToSpeech.SUCCESS) failed = true
        onInit(status)
      }
      if (!failed) tts = engine
    }
  }

  @Synchronized
  private fun onInit(status: Int) {
    val ids = requests.keys.toList()
    if (status == TextToSpeech.SUCCESS) {
      ready = true
      tts?.setOnUtteranceProgressListener(listener)
      ids.forEach { send(it) }
    } else {
      // The next request binds again.
      tts = null
      ids.forEach { finish(it, false) }
    }
  }

  private fun send(id: String) {
    val engine = tts ?: return finish(id, false)
    val request = requests[id] ?: return
    val sent = try {
      engine.setSpeechRate(SPEECH_RATE)
      engine.language = language(engine)
      engine.synthesizeToFile(request.text, Bundle(), request.file, id)
    } catch (_: Exception) {
      TextToSpeech.ERROR
    }
    if (sent != TextToSpeech.SUCCESS) finish(id, false)
  }

  /** The same choice as expo-speech makes for live speech, so both use the same voice. */
  private fun language(engine: TextToSpeech): Locale {
    val locale = Locale("en-US")
    val available = engine.isLanguageAvailable(locale)
    val usable = available != TextToSpeech.LANG_MISSING_DATA && available != TextToSpeech.LANG_NOT_SUPPORTED
    return if (usable) locale else Locale.getDefault()
  }

  @Synchronized
  private fun finish(id: String, ok: Boolean) {
    val request = requests.remove(id) ?: return
    if (ok) {
      request.resolve(Uri.fromFile(request.file).toString())
    } else {
      request.file.delete()
      request.resolve(null)
    }
  }

  @Synchronized
  fun cancel() {
    if (requests.isEmpty()) return
    if (ready) tts?.stop()
    requests.keys.toList().forEach { finish(it, false) }
  }

  fun delete(uri: String) {
    val file = File(Uri.parse(uri).path ?: return)
    if (file.parentFile == dir) file.delete()
  }

  fun clear() {
    cancel()
    dir.listFiles()?.forEach { it.delete() }
  }

  @Synchronized
  fun shutdown() {
    clear()
    tts?.shutdown()
    tts = null
    ready = false
  }

  private companion object {
    /** As used for live speech in cuePlayer.ts. */
    const val SPEECH_RATE = 1.05f
  }
}
