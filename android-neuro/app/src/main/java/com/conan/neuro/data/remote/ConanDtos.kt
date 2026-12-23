package com.conan.neuro.data.remote

import kotlinx.serialization.Serializable

@Serializable
data class HealthResponse(
    val ok: Boolean = false,
    val service: String = "",
    val buildRevision: String = "",
    val aiConfigured: Boolean = false,
    val timestamp: String = ""
)

@Serializable
data class ModelsResponse(
    val ok: Boolean = false,
    val defaultModel: String = "conan-auto",
    val activeProvider: String = "",
    val models: List<ModelInfo> = emptyList()
)

@Serializable
data class ModelInfo(
    val id: String,
    val displayName: String,
    val tagline: String = ""
)

@Serializable
data class PricingResponse(
    val ok: Boolean = false,
    val currency: String = "INR",
    val plans: List<PlanInfo> = emptyList()
)

@Serializable
data class PlanInfo(
    val id: String,
    val name: String = "",
    val priceInr: Int = 0,
    val validityDays: Int = 0,
    val dailyTurnLimit: Int = 0,
    val description: String = ""
)

@Serializable
data class GuestStatusResponse(
    val ok: Boolean = false,
    val dailyTurnsUsed: Int = 0,
    val dailyTurnLimit: Int = 5,
    val dailyTurnsRemaining: Int = 5
)

@Serializable
data class ChatMessageDto(
    val role: String,
    val content: String
)

@Serializable
data class ChatAttachmentDto(
    val kind: String, // "image" | "text"
    val name: String,
    val mimeType: String,
    val data: String
)

@Serializable
data class ChatRequestDto(
    val messages: List<ChatMessageDto>,
    val selectedClass: String,
    val board: String,
    val model: String,
    val attachment: ChatAttachmentDto? = null,
    val regenerate: Boolean = false
)

@Serializable
data class ChatStreamEvent(
    val delta: String? = null,
    val done: Boolean? = null,
    val error: String? = null,
    val requestId: String? = null,
    val model: String? = null,
    val planId: String? = null,
    val dailyTurnsUsed: Int? = null,
    val dailyTurnLimit: Int? = null,
    val dailyTurnsRemaining: Int? = null
)

@Serializable
data class RefineVoiceRequest(
    val transcript: String,
    val selectedClass: String,
    val board: String,
    val language: String // "en-IN" | "hi-IN"
)

@Serializable
data class RefineVoiceResponse(
    val ok: Boolean = false,
    val refinedText: String = "",
    val correctionsMade: Boolean = false,
    val usedAi: Boolean = false
)

@Serializable
data class SelectionImageDto(
    val mimeType: String,
    val data: String
)

@Serializable
data class LearnHistoryItemDto(
    val role: String, // "student" | "conan"
    val text: String
)

@Serializable
data class LearnTeachRequest(
    val mode: String = "friend", // "friend" | "topper" | "deep"
    val language: String = "hinglish", // "hinglish" | "english" | "hindi"
    val action: String = "teach_selection",
    val selectedClass: String,
    val board: String,
    val extractedText: String = "",
    val surroundingContext: String = "",
    val studentQuestion: String = "",
    val documentName: String = "",
    val pageNumber: Int = 1,
    val totalPages: Int = 1,
    val selectionImage: SelectionImageDto? = null,
    val history: List<LearnHistoryItemDto> = emptyList()
)

@Serializable
data class LearnBoardBlock(
    val title: String = "",
    val content: String = ""
)

@Serializable
data class LearnTeachResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val code: String? = null,
    val title: String = "",
    val summary: String = "",
    val spokenScript: String = "",
    val explanation: String = "",
    val steps: List<String> = emptyList(),
    val boardBlocks: List<LearnBoardBlock> = emptyList()
)

@Serializable
data class LearnTtsRequest(
    val text: String,
    val language: String = "hinglish",
    val voiceSource: String = "studio_ai",
    val voiceName: String = "Charon"
)

@Serializable
data class LearnTtsResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val audioBase64: String? = null,
    val mimeType: String? = null
)

@Serializable
data class VoiceStatusResponse(
    val ok: Boolean = false,
    val cloudTtsAvailable: Boolean = false
)

@Serializable
data class BillingStatusResponse(
    val ok: Boolean = false,
    val planId: String = "free",
    val status: String = "active"
)
