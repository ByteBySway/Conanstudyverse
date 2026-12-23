package com.conan.neuro.data

import com.conan.neuro.core.config.NeuroConfig
import com.conan.neuro.core.security.SecureStorage
import com.conan.neuro.data.firebase.FirebaseNeuroRepository
import com.conan.neuro.data.local.ConsentLogDao
import com.conan.neuro.data.local.ConsentLogEntity
import com.conan.neuro.data.local.ConversationDao
import com.conan.neuro.data.local.ConversationEntity
import com.conan.neuro.data.local.MemoryDao
import com.conan.neuro.data.local.MemoryEntryEntity
import com.conan.neuro.data.local.MessageDao
import com.conan.neuro.data.local.MessageEntity
import com.conan.neuro.data.remote.ChatAttachmentDto
import com.conan.neuro.data.remote.ChatMessageDto
import com.conan.neuro.data.remote.ChatRequestDto
import com.conan.neuro.data.remote.ChatStreamEvent
import com.conan.neuro.data.remote.ConanApiService
import com.conan.neuro.data.remote.ConanChatStreamClient
import com.conan.neuro.data.remote.HealthResponse
import com.conan.neuro.data.remote.LearnTeachRequest
import com.conan.neuro.data.remote.LearnTeachResponse
import com.conan.neuro.data.remote.PricingResponse
import com.conan.neuro.data.remote.RefineVoiceRequest
import com.conan.neuro.data.remote.SelectionImageDto
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class NeuroRepository @Inject constructor(
    private val apiService: ConanApiService,
    private val streamClient: ConanChatStreamClient,
    private val conversationDao: ConversationDao,
    private val messageDao: MessageDao,
    private val memoryDao: MemoryDao,
    private val consentLogDao: ConsentLogDao,
    private val firebaseRepo: FirebaseNeuroRepository,
    val secureStorage: SecureStorage,
    private val json: Json
) {
    fun observeConversations(): Flow<List<ConversationEntity>> = conversationDao.observeAll()
    fun observeRecentConversations(limit: Int = 5): Flow<List<ConversationEntity>> =
        conversationDao.observeRecent(limit)
    fun searchConversations(query: String): Flow<List<ConversationEntity>> =
        conversationDao.search(query)
    fun observeMessages(conversationId: String): Flow<List<MessageEntity>> =
        messageDao.observeByConversation(conversationId)
    fun searchMessages(query: String): Flow<List<MessageEntity>> = messageDao.searchContent(query)
    fun observeMemories(): Flow<List<MemoryEntryEntity>> = memoryDao.observeAll()
    fun observeConsentLogs(): Flow<List<ConsentLogEntity>> = consentLogDao.observeAll()

    val isFirebaseConfigured: Boolean get() = firebaseRepo.isConfigured
    val isSignedIn: Boolean get() = firebaseRepo.currentUser != null
    val currentUserEmail: String? get() = firebaseRepo.currentUser?.email
    val currentUserName: String? get() = firebaseRepo.currentUser?.displayName

    suspend fun checkHealth(): Result<HealthResponse> = runCatching { apiService.getHealth() }
    suspend fun fetchPricing(): Result<PricingResponse> = runCatching { apiService.getPricing() }
    suspend fun fetchBillingStatus() = runCatching { apiService.getBillingStatus() }

    suspend fun createOrTouchConversation(
        conversationId: String? = null,
        initialTitle: String
    ): ConversationEntity {
        val now = System.currentTimeMillis()
        val existing = conversationId?.let { conversationDao.getById(it) }
        if (existing != null) return existing
        val entity = ConversationEntity(
            id = conversationId ?: "conv_${UUID.randomUUID().toString().replace("-", "").take(16)}",
            title = initialTitle.trim().ifBlank { "New Conversation" }.take(80),
            lastMessagePreview = "",
            selectedClass = secureStorage.selectedClass,
            modelTier = secureStorage.preferredModelTier,
            createdAtMs = now,
            updatedAtMs = now
        )
        conversationDao.upsert(entity)
        return entity
    }

    suspend fun renameConversation(id: String, newTitle: String) {
        val cleaned = newTitle.trim().take(80)
        if (cleaned.isNotEmpty()) {
            conversationDao.rename(id, cleaned, System.currentTimeMillis())
        }
    }

    suspend fun deleteConversation(id: String) = conversationDao.deleteById(id)

    suspend fun saveMessage(
        conversationId: String,
        role: String,
        content: String,
        attachmentName: String? = null
    ): MessageEntity {
        val now = System.currentTimeMillis()
        val msg = MessageEntity(
            id = "msg_${UUID.randomUUID().toString().replace("-", "").take(16)}",
            conversationId = conversationId,
            role = role,
            content = content,
            attachmentName = attachmentName,
            createdAtMs = now
        )
        messageDao.upsert(msg)
        val conv = conversationDao.getById(conversationId)
        val count = messageDao.listByConversation(conversationId).size
        if (conv != null) {
            val updated = conv.copy(
                lastMessagePreview = content.replace('\n', ' ').take(140),
                messageCount = count,
                updatedAtMs = now
            )
            conversationDao.upsert(updated)
            if (secureStorage.consentCloudSync && firebaseRepo.currentUser != null) {
                val synced = firebaseRepo.syncConversation(
                    conversationId = updated.id,
                    title = updated.title,
                    preview = updated.lastMessagePreview,
                    selectedClass = updated.selectedClass,
                    modelTier = updated.modelTier,
                    messageCount = updated.messageCount
                )
                if (synced) {
                    conversationDao.upsert(updated.copy(syncedToCloud = true))
                }
            }
        }
        return msg
    }

    suspend fun streamChat(
        conversationId: String,
        attachment: ChatAttachmentDto? = null,
        regenerate: Boolean = false
    ): Flow<ChatStreamEvent> {
        val history = messageDao.listByConversation(conversationId).takeLast(24).map {
            ChatMessageDto(
                role = it.role,
                content = it.content.take(NeuroConfig.MAX_PROMPT_CHARS)
            )
        }
        return streamClient.streamChat(
            ChatRequestDto(
                messages = history,
                selectedClass = secureStorage.selectedClass,
                board = secureStorage.selectedBoard,
                model = secureStorage.preferredModelTier,
                attachment = attachment,
                regenerate = regenerate
            )
        )
    }

    suspend fun refineVoiceTranscript(transcript: String, languageTag: String): String {
        if (!firebaseRepo.isConfigured || firebaseRepo.currentUser == null || !secureStorage.consentVoiceRefinement) {
            return transcript
        }
        return runCatching {
            val res = apiService.refineVoice(
                RefineVoiceRequest(
                    transcript = transcript.take(2000),
                    selectedClass = secureStorage.selectedClass,
                    board = secureStorage.selectedBoard,
                    language = if (languageTag.startsWith("hi")) "hi-IN" else "en-IN"
                )
            )
            if (res.ok && res.refinedText.isNotBlank()) res.refinedText else transcript
        }.getOrDefault(transcript)
    }

    suspend fun analyzeVisionOrDocument(
        question: String,
        extractedText: String = "",
        documentName: String = "",
        pageNumber: Int = 1,
        totalPages: Int = 1,
        imageBase64: String? = null,
        imageMimeType: String = "image/jpeg"
    ): Result<LearnTeachResponse> = runCatching {
        apiService.learnTeach(
            LearnTeachRequest(
                mode = "friend",
                language = secureStorage.preferredLanguage,
                action = "teach_selection",
                selectedClass = secureStorage.selectedClass,
                board = secureStorage.selectedBoard,
                extractedText = extractedText.take(NeuroConfig.MAX_PDF_EXCERPT_CHARS),
                studentQuestion = question.take(1500),
                documentName = documentName.take(140),
                pageNumber = pageNumber,
                totalPages = totalPages,
                selectionImage = imageBase64?.let {
                    SelectionImageDto(
                        mimeType = imageMimeType,
                        data = it.take(NeuroConfig.MAX_IMAGE_BASE64_CHARS)
                    )
                }
            )
        )
    }

    suspend fun saveMemory(label: String, value: String, category: String = "study_note") {
        memoryDao.upsert(
            MemoryEntryEntity(
                id = "mem_${UUID.randomUUID().toString().replace("-", "").take(14)}",
                label = label.trim().take(60),
                value = value.trim().take(500),
                category = category,
                updatedAtMs = System.currentTimeMillis()
            )
        )
    }

    suspend fun deleteMemory(id: String) = memoryDao.deleteById(id)

    suspend fun logConsent(category: String, granted: Boolean) {
        consentLogDao.insert(
            ConsentLogEntity(
                id = "con_${UUID.randomUUID().toString().replace("-", "").take(14)}",
                category = category,
                granted = granted,
                policyVersion = NeuroConfig.PRIVACY_POLICY_VERSION,
                timestampMs = System.currentTimeMillis()
            )
        )
    }

    suspend fun exportLocalDataJson(): String {
        val payload = mapOf(
            "exportedAtMs" to System.currentTimeMillis().toString(),
            "policyVersion" to NeuroConfig.PRIVACY_POLICY_VERSION,
            "selectedClass" to secureStorage.selectedClass,
            "selectedBoard" to secureStorage.selectedBoard,
            "memories" to memoryDao.listAll().joinToString("; ") { "${it.label}: ${it.value}" }
        )
        return json.encodeToString(payload)
    }

    suspend fun wipeAllLocalData() {
        messageDao.deleteAll()
        conversationDao.deleteAll()
        memoryDao.deleteAll()
        consentLogDao.deleteAll()
        secureStorage.clearAll()
    }

    suspend fun signIn(email: String, password: String) = firebaseRepo.signInWithEmail(email, password)
    suspend fun register(name: String, email: String, password: String) = firebaseRepo.registerWithEmail(
        name, email, password, secureStorage.selectedClass, secureStorage.selectedBoard
    )
    fun signOut() = firebaseRepo.signOut()
    suspend fun submitParentalConsent(parentEmail: String) = firebaseRepo.submitParentalConsentRequest(parentEmail)
    suspend fun requestAccountDeletion(reason: String) = firebaseRepo.submitAccountDeletionRequest(reason)
}
