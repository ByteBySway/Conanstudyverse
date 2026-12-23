package com.conan.neuro.ui.viewmodel

import android.content.Context
import android.content.Intent
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.conan.neuro.core.theme.ThemeMode
import com.conan.neuro.data.NeuroRepository
import com.conan.neuro.data.local.ConversationEntity
import com.conan.neuro.data.local.MemoryEntryEntity
import com.conan.neuro.data.local.MessageEntity
import com.conan.neuro.data.remote.ChatAttachmentDto
import com.conan.neuro.data.remote.HealthResponse
import com.conan.neuro.data.remote.LearnTeachResponse
import com.conan.neuro.data.remote.PlanInfo
import com.conan.neuro.engine.command.CommandAction
import com.conan.neuro.engine.command.NeuroCommandEngine
import com.conan.neuro.engine.command.PendingCommand
import com.conan.neuro.engine.vision.MediaProjectionService
import com.conan.neuro.engine.vision.ScreenCaptureSession
import com.conan.neuro.engine.voice.AndroidSpeechRecognizerEngine
import com.conan.neuro.engine.voice.AndroidTtsEngine
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

data class NeuroUiState(
    val themeMode: ThemeMode = ThemeMode.DARK,
    val selectedClass: String = "Class 10",
    val selectedBoard: String = "CBSE",
    val preferredLanguage: String = "hinglish",
    val preferredModelTier: String = "conan-auto",
    val ttsRate: Float = 1.0f,
    val useCloudTts: Boolean = false,
    val ageGroup: String = "unspecified",
    val consentCloudSync: Boolean = true,
    val consentVoiceRefinement: Boolean = false,
    val parentalConsentStatus: String = "not_required",
    val activeConversationId: String? = null,
    val streamingReply: String = "",
    val isStreaming: Boolean = false,
    val lastError: String? = null,
    val infoMessage: String? = null,
    val searchQuery: String = "",
    val continuousVoiceMode: Boolean = false,
    val voiceStatusNote: String = "Tap the orb to start speaking.",
    val visionLoading: Boolean = false,
    val visionResponse: LearnTeachResponse? = null,
    val pendingCommand: PendingCommand? = null,
    val health: HealthResponse? = null,
    val plans: List<PlanInfo> = emptyList(),
    val currentPlanId: String = "free",
    val authLoading: Boolean = false,
    val isSignedIn: Boolean = false,
    val userEmail: String? = null,
    val userName: String? = null,
    val isFirebaseConfigured: Boolean = false,
    val exportedJsonPreview: String? = null
)

@HiltViewModel
class NeuroViewModel @Inject constructor(
    private val repository: NeuroRepository,
    val speechEngine: AndroidSpeechRecognizerEngine,
    val ttsEngine: AndroidTtsEngine,
    private val commandEngine: NeuroCommandEngine
) : ViewModel() {

    private val storage = repository.secureStorage

    private val _uiState = MutableStateFlow(
        NeuroUiState(
            themeMode = runCatching { ThemeMode.valueOf(storage.themeMode) }.getOrDefault(ThemeMode.DARK),
            selectedClass = storage.selectedClass,
            selectedBoard = storage.selectedBoard,
            preferredLanguage = storage.preferredLanguage,
            preferredModelTier = storage.preferredModelTier,
            ttsRate = storage.ttsSpeechRate,
            useCloudTts = storage.useCloudTts,
            ageGroup = storage.ageGroup,
            consentCloudSync = storage.consentCloudSync,
            consentVoiceRefinement = storage.consentVoiceRefinement,
            parentalConsentStatus = storage.parentalConsentStatus,
            isSignedIn = repository.isSignedIn,
            userEmail = repository.currentUserEmail,
            userName = repository.currentUserName,
            isFirebaseConfigured = repository.isFirebaseConfigured
        )
    )
    val uiState: StateFlow<NeuroUiState> = _uiState.asStateFlow()

    val recentConversations: StateFlow<List<ConversationEntity>> =
        repository.observeRecentConversations(5)
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val allConversations: StateFlow<List<ConversationEntity>> =
        repository.observeConversations()
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val memories: StateFlow<List<MemoryEntryEntity>> =
        repository.observeMemories()
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val screenShareState = ScreenCaptureSession.state

    private val activeConvIdFlow = MutableStateFlow<String?>(null)

    @kotlinx.coroutines.ExperimentalCoroutinesApi
    val activeMessages: StateFlow<List<MessageEntity>> =
        activeConvIdFlow.flatMapLatest { id ->
            if (id == null) flowOf(emptyList()) else repository.observeMessages(id)
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val searchQueryFlow = MutableStateFlow("")

    @kotlinx.coroutines.ExperimentalCoroutinesApi
    val searchResults: StateFlow<Pair<List<ConversationEntity>, List<MessageEntity>>> =
        searchQueryFlow.flatMapLatest { q ->
            val trimmed = q.trim()
            if (trimmed.isEmpty()) {
                flowOf(emptyList<ConversationEntity>() to emptyList())
            } else {
                combine(
                    repository.searchConversations(trimmed),
                    repository.searchMessages(trimmed)
                ) { convs, msgs -> convs to msgs }
            }
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList<ConversationEntity>() to emptyList())

    private var streamJob: Job? = null

    init {
        if (storage.isSessionExpired()) {
            repository.signOut()
        }
        storage.lastActiveEpochMs = System.currentTimeMillis()
        refreshBackendStatus()
    }

    fun hasCompletedOnboarding(): Boolean = storage.onboardingCompleted

    fun completeOnboarding(ageGroup: String, cloudSync: Boolean) {
        storage.ageGroup = ageGroup
        storage.consentCloudSync = cloudSync
        storage.onboardingCompleted = true
        viewModelScope.launch {
            repository.logConsent("essential_account", true)
            repository.logConsent("cloud_sync", cloudSync)
        }
        _uiState.value = _uiState.value.copy(
            ageGroup = ageGroup,
            consentCloudSync = cloudSync
        )
    }

    fun refreshBackendStatus() {
        viewModelScope.launch {
            repository.checkHealth().onSuccess { health ->
                _uiState.value = _uiState.value.copy(health = health)
            }
            repository.fetchPricing().onSuccess { pricing ->
                _uiState.value = _uiState.value.copy(plans = pricing.plans)
            }
            if (repository.isSignedIn) {
                repository.fetchBillingStatus().onSuccess { status ->
                    _uiState.value = _uiState.value.copy(currentPlanId = status.planId)
                }
            }
        }
    }

    fun openConversation(conversationId: String?) {
        activeConvIdFlow.value = conversationId
        _uiState.value = _uiState.value.copy(
            activeConversationId = conversationId,
            streamingReply = "",
            lastError = null
        )
    }

    fun sendChatMessage(
        text: String,
        attachment: ChatAttachmentDto? = null,
        speakReply: Boolean = false
    ) {
        val cleaned = text.trim()
        if (cleaned.isEmpty() && attachment == null) return

        // Check if input matches a supported device command
        val matchedCommand = commandEngine.parseCommand(cleaned)
        if (matchedCommand != null && attachment == null) {
            if (matchedCommand.requiresConfirmation) {
                _uiState.value = _uiState.value.copy(pendingCommand = matchedCommand)
                return
            } else if (matchedCommand.action !is CommandAction.NavigateInApp) {
                commandEngine.execute(matchedCommand)
                return
            }
        }

        streamJob?.cancel()
        streamJob = viewModelScope.launch {
            val conv = repository.createOrTouchConversation(
                conversationId = _uiState.value.activeConversationId,
                initialTitle = cleaned.ifBlank { attachment?.name ?: "Study Chat" }
            )
            activeConvIdFlow.value = conv.id
            _uiState.value = _uiState.value.copy(
                activeConversationId = conv.id,
                isStreaming = true,
                streamingReply = "",
                lastError = null
            )

            repository.saveMessage(conv.id, "user", cleaned.ifBlank { "Please analyse this attachment." }, attachment?.name)
            runStream(conv.id, attachment, regenerate = false, speakReply = speakReply)
        }
    }

    fun regenerateLastReply() {
        val convId = _uiState.value.activeConversationId ?: return
        streamJob?.cancel()
        streamJob = viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isStreaming = true, streamingReply = "", lastError = null)
            runStream(convId, attachment = null, regenerate = true, speakReply = false)
        }
    }

    fun stopGeneration() {
        streamJob?.cancel()
        ttsEngine.stop()
        val partial = _uiState.value.streamingReply.trim()
        val convId = _uiState.value.activeConversationId
        if (partial.isNotEmpty() && convId != null) {
            viewModelScope.launch {
                repository.saveMessage(convId, "assistant", partial)
            }
        }
        _uiState.value = _uiState.value.copy(isStreaming = false, streamingReply = "")
    }

    private suspend fun runStream(
        conversationId: String,
        attachment: ChatAttachmentDto?,
        regenerate: Boolean,
        speakReply: Boolean
    ) {
        val builder = StringBuilder()
        var encounteredError: String? = null

        repository.streamChat(conversationId, attachment, regenerate).collect { event ->
            if (!event.error.isNullOrBlank()) {
                encounteredError = event.error
            }
            if (!event.delta.isNullOrEmpty()) {
                builder.append(event.delta)
                _uiState.value = _uiState.value.copy(streamingReply = builder.toString())
            }
        }

        val finalText = builder.toString().trim()
        if (finalText.isNotEmpty()) {
            repository.saveMessage(conversationId, "assistant", finalText)
            if (speakReply) {
                val langTag = if (_uiState.value.preferredLanguage == "hindi") "hi-IN" else "en-IN"
                ttsEngine.speak(finalText, langTag, _uiState.value.ttsRate) {
                    if (_uiState.value.continuousVoiceMode) {
                        speechEngine.startListening(langTag)
                    }
                }
            }
        }
        _uiState.value = _uiState.value.copy(
            isStreaming = false,
            streamingReply = "",
            lastError = encounteredError
        )
    }

    fun confirmPendingCommand() {
        val cmd = _uiState.value.pendingCommand ?: return
        val ok = commandEngine.execute(cmd)
        _uiState.value = _uiState.value.copy(
            pendingCommand = null,
            infoMessage = if (ok) "${cmd.label} launched." else "Could not open target app on this device."
        )
    }

    fun dismissPendingCommand() {
        _uiState.value = _uiState.value.copy(pendingCommand = null)
    }

    fun handleVoiceResult(rawTranscript: String) {
        val cleaned = rawTranscript.trim()
        if (cleaned.isEmpty()) return
        val langTag = if (_uiState.value.preferredLanguage == "hindi") "hi-IN" else "en-IN"
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(voiceStatusNote = "Processing \"$cleaned\"…")
            val refined = repository.refineVoiceTranscript(cleaned, langTag)
            sendChatMessage(refined, speakReply = true)
            _uiState.value = _uiState.value.copy(voiceStatusNote = "Heard: \"$refined\"")
        }
    }

    fun toggleContinuousVoice(enabled: Boolean) {
        _uiState.value = _uiState.value.copy(continuousVoiceMode = enabled)
    }

    fun stopSpeaking() = ttsEngine.stop()

    fun analyzeScreenFrame(context: Context, question: String) {
        val current = ScreenCaptureSession.state.value
        val base64 = current.lastCapturedBase64
        if (base64.isNullOrBlank()) {
            // Request a single frame first
            ScreenCaptureSession.pendingCaptureRequest = { ok ->
                if (ok) {
                    val captured = ScreenCaptureSession.state.value.lastCapturedBase64
                    if (!captured.isNullOrBlank()) {
                        runVisionCall(question, captured, "screen-capture.jpg")
                    }
                } else {
                    _uiState.value = _uiState.value.copy(lastError = "Could not capture screen frame. Try again.")
                }
                ScreenCaptureSession.pendingCaptureRequest = null
            }
            val intent = Intent(context, MediaProjectionService::class.java).apply {
                action = MediaProjectionService.ACTION_CAPTURE_ONCE
            }
            context.startService(intent)
        } else {
            runVisionCall(question, base64, "screen-capture.jpg")
        }
    }

    fun runVisionCall(
        question: String,
        imageBase64: String? = null,
        docName: String = "",
        extractedText: String = "",
        pageNumber: Int = 1,
        totalPages: Int = 1
    ) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(visionLoading = true, lastError = null)
            val result = repository.analyzeVisionOrDocument(
                question = question.ifBlank { "Explain this visible content clearly." },
                extractedText = extractedText,
                documentName = docName,
                pageNumber = pageNumber,
                totalPages = totalPages,
                imageBase64 = imageBase64
            )
            result.onSuccess { res ->
                _uiState.value = _uiState.value.copy(
                    visionLoading = false,
                    visionResponse = res,
                    lastError = if (!res.ok) res.error ?: "Analysis could not complete." else null
                )
            }.onFailure { err ->
                _uiState.value = _uiState.value.copy(
                    visionLoading = false,
                    lastError = err.message ?: "Unable to analyse content right now."
                )
            }
        }
    }

    fun renameConversation(id: String, title: String) {
        viewModelScope.launch { repository.renameConversation(id, title) }
    }

    fun deleteConversation(id: String) {
        viewModelScope.launch {
            repository.deleteConversation(id)
            if (_uiState.value.activeConversationId == id) openConversation(null)
        }
    }

    fun updateSearchQuery(query: String) {
        searchQueryFlow.value = query
        _uiState.value = _uiState.value.copy(searchQuery = query)
    }

    fun setThemeMode(mode: ThemeMode) {
        storage.themeMode = mode.name
        _uiState.value = _uiState.value.copy(themeMode = mode)
    }

    fun setClassAndBoard(selectedClass: String, board: String) {
        storage.selectedClass = selectedClass
        storage.selectedBoard = board
        _uiState.value = _uiState.value.copy(selectedClass = selectedClass, selectedBoard = board)
    }

    fun setLanguage(lang: String) {
        storage.preferredLanguage = lang
        _uiState.value = _uiState.value.copy(preferredLanguage = lang)
    }

    fun setModelTier(tier: String) {
        storage.preferredModelTier = tier
        _uiState.value = _uiState.value.copy(preferredModelTier = tier)
    }

    fun setTtsRate(rate: Float) {
        storage.ttsSpeechRate = rate
        _uiState.value = _uiState.value.copy(ttsRate = rate)
    }

    fun setConsentCloudSync(granted: Boolean) {
        storage.consentCloudSync = granted
        _uiState.value = _uiState.value.copy(consentCloudSync = granted)
        viewModelScope.launch { repository.logConsent("cloud_sync", granted) }
    }

    fun setConsentVoiceRefinement(granted: Boolean) {
        storage.consentVoiceRefinement = granted
        _uiState.value = _uiState.value.copy(consentVoiceRefinement = granted)
        viewModelScope.launch { repository.logConsent("voice_refinement", granted) }
    }

    fun addMemory(label: String, value: String) {
        if (label.isBlank() || value.isBlank()) return
        viewModelScope.launch { repository.saveMemory(label, value) }
    }

    fun deleteMemory(id: String) {
        viewModelScope.launch { repository.deleteMemory(id) }
    }

    fun exportData() {
        viewModelScope.launch {
            val json = repository.exportLocalDataJson()
            _uiState.value = _uiState.value.copy(
                exportedJsonPreview = json,
                infoMessage = "Export prepared below."
            )
        }
    }

    fun submitParentalConsent(parentEmail: String) {
        viewModelScope.launch {
            storage.parentalConsentEmail = parentEmail
            storage.parentalConsentStatus = "pending"
            _uiState.value = _uiState.value.copy(parentalConsentStatus = "pending")
            repository.submitParentalConsent(parentEmail)
                .onSuccess {
                    _uiState.value = _uiState.value.copy(infoMessage = "Parental consent request recorded.")
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(lastError = it.message)
                }
        }
    }

    fun wipeAllDataAndReset() {
        viewModelScope.launch {
            repository.requestAccountDeletion("User initiated data wipe in CONAN NEURO")
            repository.wipeAllLocalData()
            repository.signOut()
            openConversation(null)
            _uiState.value = NeuroUiState(
                isFirebaseConfigured = repository.isFirebaseConfigured,
                infoMessage = "Local conversations, memories, and consents cleared."
            )
        }
    }

    fun signIn(email: String, password: String, onSuccess: () -> Unit) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(authLoading = true, lastError = null)
            repository.signIn(email, password)
                .onSuccess { user ->
                    _uiState.value = _uiState.value.copy(
                        authLoading = false,
                        isSignedIn = true,
                        userEmail = user.email,
                        userName = user.displayName
                    )
                    refreshBackendStatus()
                    onSuccess()
                }
                .onFailure { err ->
                    _uiState.value = _uiState.value.copy(
                        authLoading = false,
                        lastError = err.message ?: "Sign-in failed."
                    )
                }
        }
    }

    fun register(name: String, email: String, password: String, onSuccess: () -> Unit) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(authLoading = true, lastError = null)
            repository.register(name, email, password)
                .onSuccess { user ->
                    _uiState.value = _uiState.value.copy(
                        authLoading = false,
                        isSignedIn = true,
                        userEmail = user.email,
                        userName = name
                    )
                    onSuccess()
                }
                .onFailure { err ->
                    _uiState.value = _uiState.value.copy(
                        authLoading = false,
                        lastError = err.message ?: "Registration failed."
                    )
                }
        }
    }

    fun signOut() {
        repository.signOut()
        _uiState.value = _uiState.value.copy(
            isSignedIn = false,
            userEmail = null,
            userName = null,
            currentPlanId = "free"
        )
    }

    fun clearBanner() {
        _uiState.value = _uiState.value.copy(lastError = null, infoMessage = null)
    }

    override fun onCleared() {
        speechEngine.release()
        ttsEngine.release()
        super.onCleared()
    }
}
