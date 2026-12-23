package com.conan.neuro.engine.voice

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.Locale
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

data class SpeechRecognitionState(
    val isAvailable: Boolean = false,
    val isListening: Boolean = false,
    val partialText: String = "",
    val finalText: String = "",
    val rmsDb: Float = 0f,
    val languageTag: String = "en-IN",
    val errorMessage: String? = null
)

interface SpeechToTextEngine {
    val state: StateFlow<SpeechRecognitionState>
    val engineName: String
    val supportsOfflineMode: Boolean
    fun startListening(languageTag: String)
    fun stopListening()
    fun cancel()
    fun release()
}

interface TextToSpeechEngine {
    val isSpeaking: StateFlow<Boolean>
    val engineName: String
    fun speak(text: String, languageTag: String, rate: Float = 1.0f, onComplete: (() -> Unit)? = null)
    fun stop()
    fun release()
}

/**
 * Baseline Android SpeechRecognizer implementation supporting Indian English (en-IN)
 * and Hindi (hi-IN). Does not falsely advertise offline recognition.
 */
@Singleton
class AndroidSpeechRecognizerEngine @Inject constructor(
    @ApplicationContext private val context: Context
) : SpeechToTextEngine {

    private var recognizer: SpeechRecognizer? = null

    private val _state = MutableStateFlow(
        SpeechRecognitionState(isAvailable = SpeechRecognizer.isRecognitionAvailable(context))
    )
    override val state: StateFlow<SpeechRecognitionState> = _state.asStateFlow()

    override val engineName: String = "Android SpeechRecognizer"
    override val supportsOfflineMode: Boolean = false

    override fun startListening(languageTag: String) {
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            _state.value = _state.value.copy(
                isAvailable = false,
                isListening = false,
                errorMessage = "Speech recognition service is unavailable on this device."
            )
            return
        }

        stopListening()
        val instance = SpeechRecognizer.createSpeechRecognizer(context)
        recognizer = instance

        instance.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {
                _state.value = _state.value.copy(
                    isListening = true,
                    partialText = "",
                    errorMessage = null,
                    languageTag = languageTag
                )
            }

            override fun onBeginningOfSpeech() = Unit

            override fun onRmsChanged(rmsdB: Float) {
                _state.value = _state.value.copy(rmsDb = rmsdB.coerceIn(0f, 12f))
            }

            override fun onBufferReceived(buffer: ByteArray?) = Unit

            override fun onEndOfSpeech() {
                _state.value = _state.value.copy(isListening = false, rmsDb = 0f)
            }

            override fun onError(error: Int) {
                val message = when (error) {
                    SpeechRecognizer.ERROR_AUDIO -> "Audio recording error. Check microphone availability."
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is required for voice input."
                    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
                        "Network needed by this device's speech engine. Check your connection."
                    SpeechRecognizer.ERROR_NO_MATCH -> "Didn't catch that. Tap the mic and try again."
                    SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech detected."
                    else -> "Voice recognition interrupted (code $error)."
                }
                _state.value = _state.value.copy(
                    isListening = false,
                    rmsDb = 0f,
                    errorMessage = message
                )
            }

            override fun onResults(results: Bundle?) {
                val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                val transcript = matches?.firstOrNull().orEmpty().trim()
                _state.value = _state.value.copy(
                    isListening = false,
                    rmsDb = 0f,
                    finalText = transcript,
                    partialText = transcript
                )
            }

            override fun onPartialResults(partialResults: Bundle?) {
                val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                val partial = matches?.firstOrNull().orEmpty()
                if (partial.isNotBlank()) {
                    _state.value = _state.value.copy(partialText = partial)
                }
            }

            override fun onEvent(eventType: Int, params: Bundle?) = Unit
        })

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageTag)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, languageTag)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }

        runCatching {
            instance.startListening(intent)
        }.onFailure {
            _state.value = _state.value.copy(
                isListening = false,
                errorMessage = "Could not start voice recognition on this device."
            )
        }
    }

    override fun stopListening() {
        runCatching { recognizer?.stopListening() }
        _state.value = _state.value.copy(isListening = false, rmsDb = 0f)
    }

    override fun cancel() {
        runCatching { recognizer?.cancel() }
        _state.value = _state.value.copy(isListening = false, rmsDb = 0f, partialText = "")
    }

    override fun release() {
        runCatching { recognizer?.destroy() }
        recognizer = null
    }
}

/**
 * Baseline on-device Android TextToSpeech engine with interruptible playback.
 */
@Singleton
class AndroidTtsEngine @Inject constructor(
    @ApplicationContext private val context: Context
) : TextToSpeechEngine {

    private var tts: TextToSpeech? = null
    private var initialized = false

    private val _isSpeaking = MutableStateFlow(false)
    override val isSpeaking: StateFlow<Boolean> = _isSpeaking.asStateFlow()

    override val engineName: String = "Android TextToSpeech"

    private fun ensureInitialized(onReady: () -> Unit) {
        if (initialized && tts != null) {
            onReady()
            return
        }
        tts = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) {
                initialized = true
                onReady()
            }
        }
    }

    override fun speak(text: String, languageTag: String, rate: Float, onComplete: (() -> Unit)?) {
        val cleaned = text.replace(Regex("[*_`#]+"), "").trim()
        if (cleaned.isEmpty()) return

        ensureInitialized {
            val engine = tts ?: return@ensureInitialized
            val locale = Locale.forLanguageTag(languageTag)
            engine.language = locale
            engine.setSpeechRate(rate.coerceIn(0.6f, 1.6f))
            val utteranceId = UUID.randomUUID().toString()
            engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) {
                    _isSpeaking.value = true
                }

                override fun onDone(id: String?) {
                    _isSpeaking.value = false
                    onComplete?.invoke()
                }

                @Deprecated("Deprecated in Java")
                override fun onError(id: String?) {
                    _isSpeaking.value = false
                    onComplete?.invoke()
                }
            })
            engine.speak(cleaned, TextToSpeech.QUEUE_FLUSH, null, utteranceId)
        }
    }

    override fun stop() {
        runCatching { tts?.stop() }
        _isSpeaking.value = false
    }

    override fun release() {
        runCatching { tts?.shutdown() }
        tts = null
        initialized = false
        _isSpeaking.value = false
    }
}
