package com.conan.neuro.core.config

import com.conan.neuro.BuildConfig

/**
 * Central non-secret runtime configuration.
 * All private AI model credentials remain exclusively server-side on the CONAN AI backend.
 */
object NeuroConfig {
    val apiBaseUrl: String = BuildConfig.CONAN_API_BASE_URL.let { url ->
        if (url.endsWith("/")) url else "$url/"
    }

    val firestoreDatabaseId: String = BuildConfig.CONAN_FIRESTORE_DB_ID

    const val DEFAULT_CLASS = "Class 10"
    const val DEFAULT_BOARD = "CBSE"
    const val DEFAULT_LANGUAGE = "hinglish"
    const val PRIVACY_POLICY_VERSION = "2025-dpdp-v1"

    // Configurable routing tiers mapped by backend GET /api/conan/models
    const val TIER_AUTO = "conan-auto"
    const val TIER_FAST = "gemini-3.1-flash-lite"
    const val TIER_REASONING = "gemini-4-hydrogen"

    // Hard payload boundaries aligned with CONAN AI Express API limits
    const val MAX_IMAGE_BASE64_CHARS = 4_800_000
    const val MAX_PDF_EXCERPT_CHARS = 4_500
    const val MAX_PROMPT_CHARS = 4_000

    val SUPPORTED_CLASSES = listOf(
        "Class 6", "Class 7", "Class 8", "Class 9",
        "Class 10", "Class 11", "Class 12", "Competitive Exams"
    )

    val SUPPORTED_BOARDS = listOf("CBSE", "ICSE", "State Board", "Competitive")
}
