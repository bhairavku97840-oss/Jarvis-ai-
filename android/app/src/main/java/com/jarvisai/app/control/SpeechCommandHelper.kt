package com.jarvisai.app.control

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import java.util.Locale

/**
 * Lightweight native Android Speech-to-Text + Text-to-Speech helper for quick phone-control
 * voice commands ("YouTube खोलो", "सुबह 7 बजे अलार्म लगाओ", "रुको").
 * Complements the bidirectional Gemini Live WebSocket voice assistant.
 */
class SpeechCommandHelper(private val context: Context) {

    private val mainHandler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var tts: TextToSpeech? = null
    @Volatile
    private var ttsReady = false

    init {
        runCatching {
            tts = TextToSpeech(context.applicationContext) { status ->
                ttsReady = (status == TextToSpeech.SUCCESS)
            }
        }
    }

    fun isRecognitionAvailable(): Boolean = SpeechRecognizer.isRecognitionAvailable(context)

    fun startListening(
        languageCode: String,
        onPartial: (String) -> Unit,
        onResult: (String) -> Unit,
        onError: (String) -> Unit
    ) {
        mainHandler.post {
            stopListeningInternal()
            if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                onError("Android Speech Recognition service is not available on this device. You can still type commands or use Live Voice.")
                return@post
            }
            val sr = SpeechRecognizer.createSpeechRecognizer(context)
            recognizer = sr
            sr.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) = Unit
                override fun onBeginningOfSpeech() = Unit
                override fun onRmsChanged(rmsdB: Float) = Unit
                override fun onBufferReceived(buffer: ByteArray?) = Unit
                override fun onEndOfSpeech() = Unit
                override fun onEvent(eventType: Int, params: Bundle?) = Unit

                override fun onPartialResults(partialResults: Bundle?) {
                    val partial = partialResults
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()
                        ?.trim()
                        .orEmpty()
                    if (partial.isNotEmpty()) onPartial(partial)
                }

                override fun onResults(results: Bundle?) {
                    val text = results
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()
                        ?.trim()
                        .orEmpty()
                    stopListeningInternal()
                    if (text.isNotEmpty()) onResult(text) else onError("No speech recognized. Please try again.")
                }

                override fun onError(error: Int) {
                    stopListeningInternal()
                    val reason = when (error) {
                        SpeechRecognizer.ERROR_AUDIO -> "Audio recording error."
                        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is required."
                        SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Network error during speech recognition."
                        SpeechRecognizer.ERROR_NO_MATCH -> "Could not understand speech. Try speaking clearly."
                        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "Listening timed out."
                        else -> "Speech recognition stopped (code $error)."
                    }
                    onError(reason)
                }
            })

            val localeTag = toBcp47(languageCode)
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, localeTag)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, localeTag)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            }
            runCatching { sr.startListening(intent) }
                .onFailure { err ->
                    stopListeningInternal()
                    onError("Could not start microphone recognition: ${err.message}")
                }
        }
    }

    fun speak(text: String, languageCode: String) {
        val clean = text.trim()
        if (!ttsReady || clean.isEmpty()) return
        val engine = tts ?: return
        val locale = Locale.forLanguageTag(toBcp47(languageCode))
        val res = engine.setLanguage(locale)
        if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
            engine.setLanguage(Locale.US)
        }
        engine.speak(clean.take(500), TextToSpeech.QUEUE_FLUSH, null, "jarvis_cmd_tts")
    }

    fun stopAll() {
        mainHandler.post {
            stopListeningInternal()
            runCatching { tts?.stop() }
        }
    }

    fun release() {
        mainHandler.post {
            stopListeningInternal()
            runCatching {
                tts?.stop()
                tts?.shutdown()
            }
            tts = null
            ttsReady = false
        }
    }

    private fun stopListeningInternal() {
        runCatching {
            recognizer?.cancel()
            recognizer?.destroy()
        }
        recognizer = null
    }

    private fun toBcp47(code: String): String = when (code.lowercase()) {
        "hi" -> "hi-IN"
        "en" -> "en-IN"
        "ur" -> "ur-IN"
        "bn" -> "bn-IN"
        "ta" -> "ta-IN"
        "te" -> "te-IN"
        "mr" -> "mr-IN"
        "gu" -> "gu-IN"
        "pa" -> "pa-IN"
        "ml" -> "ml-IN"
        "kn" -> "kn-IN"
        "ar" -> "ar-SA"
        "fr" -> "fr-FR"
        "es" -> "es-ES"
        "de" -> "de-DE"
        "ja" -> "ja-JP"
        "pt" -> "pt-BR"
        else -> "hi-IN"
    }
}
