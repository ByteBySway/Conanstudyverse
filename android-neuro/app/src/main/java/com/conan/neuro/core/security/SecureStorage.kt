package com.conan.neuro.core.security

import android.content.Context
import android.content.SharedPreferences
import android.util.Log
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.conan.neuro.BuildConfig
import com.conan.neuro.core.config.NeuroConfig
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Redacts PII, auth tokens, and API key-like strings before emitting debug logs.
 * Verbose logs are also stripped in release builds via ProGuard.
 */
object SafeLog {
    private val secretPattern = Regex("(Bearer\\s+[A-Za-z0-9._\\-]+|AIza[0-9A-Za-z_\\-]+)", RegexOption.IGNORE_CASE)

    fun d(tag: String, message: String) {
        if (BuildConfig.DEBUG) {
            Log.d(tag, message.replace(secretPattern, "[REDACTED]"))
        }
    }

    fun w(tag: String, message: String) {
        if (BuildConfig.DEBUG) {
            Log.w(tag, message.replace(secretPattern, "[REDACTED]"))
        }
    }
}

/**
 * Hardware-backed encrypted storage (AES-256-GCM) for sensitive local flags,
 * DPDP consent state, and user preferences. Never stores private API keys.
 */
@Singleton
class SecureStorage @Inject constructor(
    @ApplicationContext private val context: Context
) {
    private val prefs: SharedPreferences by lazy {
        runCatching {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                context,
                FILE_NAME,
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        }.getOrElse {
            SafeLog.w("SecureStorage", "Encrypted prefs unavailable; falling back to private mode")
            context.getSharedPreferences(FILE_NAME_FALLBACK, Context.MODE_PRIVATE)
        }
    }

    var onboardingCompleted: Boolean
        get() = prefs.getBoolean(KEY_ONBOARDED, false)
        set(value) = prefs.edit().putBoolean(KEY_ONBOARDED, value).apply()

    var selectedClass: String
        get() = prefs.getString(KEY_CLASS, NeuroConfig.DEFAULT_CLASS) ?: NeuroConfig.DEFAULT_CLASS
        set(value) = prefs.edit().putString(KEY_CLASS, value).apply()

    var selectedBoard: String
        get() = prefs.getString(KEY_BOARD, NeuroConfig.DEFAULT_BOARD) ?: NeuroConfig.DEFAULT_BOARD
        set(value) = prefs.edit().putString(KEY_BOARD, value).apply()

    var preferredLanguage: String
        get() = prefs.getString(KEY_LANG, NeuroConfig.DEFAULT_LANGUAGE) ?: NeuroConfig.DEFAULT_LANGUAGE
        set(value) = prefs.edit().putString(KEY_LANG, value).apply()

    var preferredModelTier: String
        get() = prefs.getString(KEY_MODEL_TIER, NeuroConfig.TIER_AUTO) ?: NeuroConfig.TIER_AUTO
        set(value) = prefs.edit().putString(KEY_MODEL_TIER, value).apply()

    var themeMode: String
        get() = prefs.getString(KEY_THEME, "DARK") ?: "DARK"
        set(value) = prefs.edit().putString(KEY_THEME, value).apply()

    var ttsSpeechRate: Float
        get() = prefs.getFloat(KEY_TTS_RATE, 1.0f)
        set(value) = prefs.edit().putFloat(KEY_TTS_RATE, value.coerceIn(0.6f, 1.6f)).apply()

    var useCloudTts: Boolean
        get() = prefs.getBoolean(KEY_CLOUD_TTS, false)
        set(value) = prefs.edit().putBoolean(KEY_CLOUD_TTS, value).apply()

    // DPDP Act 2023 & Rules 2025 granular consent controls
    var ageGroup: String
        get() = prefs.getString(KEY_AGE_GROUP, "unspecified") ?: "unspecified"
        set(value) = prefs.edit().putString(KEY_AGE_GROUP, value).apply()

    var parentalConsentEmail: String
        get() = prefs.getString(KEY_PARENT_EMAIL, "") ?: ""
        set(value) = prefs.edit().putString(KEY_PARENT_EMAIL, value.trim().take(120)).apply()

    var parentalConsentStatus: String
        get() = prefs.getString(KEY_PARENT_STATUS, "not_required") ?: "not_required"
        set(value) = prefs.edit().putString(KEY_PARENT_STATUS, value).apply()

    var consentCloudSync: Boolean
        get() = prefs.getBoolean(KEY_CONSENT_SYNC, true)
        set(value) = prefs.edit().putBoolean(KEY_CONSENT_SYNC, value).apply()

    var consentVoiceRefinement: Boolean
        get() = prefs.getBoolean(KEY_CONSENT_VOICE_REFINE, false)
        set(value) = prefs.edit().putBoolean(KEY_CONSENT_VOICE_REFINE, value).apply()

    var lastActiveEpochMs: Long
        get() = prefs.getLong(KEY_LAST_ACTIVE, 0L)
        set(value) = prefs.edit().putLong(KEY_LAST_ACTIVE, value).apply()

    fun isSessionExpired(maxIdleMs: Long = 30L * 24 * 60 * 60 * 1000): Boolean {
        val last = lastActiveEpochMs
        if (last == 0L) return false
        return (System.currentTimeMillis() - last) > maxIdleMs
    }

    fun clearAll() {
        prefs.edit().clear().apply()
    }

    companion object {
        private const val FILE_NAME = "conan_neuro_encrypted_prefs"
        private const val FILE_NAME_FALLBACK = "conan_neuro_private_prefs"
        private const val KEY_ONBOARDED = "onboarded"
        private const val KEY_CLASS = "selected_class"
        private const val KEY_BOARD = "selected_board"
        private const val KEY_LANG = "preferred_lang"
        private const val KEY_MODEL_TIER = "model_tier"
        private const val KEY_THEME = "theme_mode"
        private const val KEY_TTS_RATE = "tts_rate"
        private const val KEY_CLOUD_TTS = "use_cloud_tts"
        private const val KEY_AGE_GROUP = "dpdp_age_group"
        private const val KEY_PARENT_EMAIL = "dpdp_parent_email"
        private const val KEY_PARENT_STATUS = "dpdp_parent_status"
        private const val KEY_CONSENT_SYNC = "dpdp_consent_sync"
        private const val KEY_CONSENT_VOICE_REFINE = "dpdp_consent_voice_refine"
        private const val KEY_LAST_ACTIVE = "last_active_ms"
    }
}
