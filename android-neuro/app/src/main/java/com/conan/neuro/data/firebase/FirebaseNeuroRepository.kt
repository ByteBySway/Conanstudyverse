package com.conan.neuro.data.firebase

import android.content.Context
import com.conan.neuro.core.config.NeuroConfig
import com.conan.neuro.core.security.SafeLog
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.tasks.await
import java.time.Instant
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Safely wraps Firebase Authentication and Cloud Firestore using the existing
 * CONAN AI database ID and collection rules:
 * - conan_profiles/{uid}
 * - conan_conversations/{conversationId}/messages/{messageId}
 * - parental_consents/{consentId}
 * - deletion_requests/{requestId}
 * - data_export_requests/{requestId}
 *
 * If google-services.json has not been added yet, exposes isConfigured = false
 * so the UI shows an honest setup state instead of crashing.
 */
@Singleton
class FirebaseNeuroRepository @Inject constructor(
    @ApplicationContext private val context: Context
) {
    val auth: FirebaseAuth? by lazy {
        runCatching {
            if (FirebaseApp.getApps(context).isEmpty()) {
                FirebaseApp.initializeApp(context) ?: return@runCatching null
            }
            FirebaseAuth.getInstance()
        }.getOrNull()
    }

    val firestore: FirebaseFirestore? by lazy {
        runCatching {
            if (FirebaseApp.getApps(context).isEmpty()) {
                FirebaseApp.initializeApp(context) ?: return@runCatching null
            }
            FirebaseFirestore.getInstance(FirebaseApp.getInstance(), NeuroConfig.firestoreDatabaseId)
        }.getOrNull()
    }

    val isConfigured: Boolean
        get() = auth != null && firestore != null

    val currentUser: FirebaseUser?
        get() = auth?.currentUser

    suspend fun signInWithEmail(email: String, password: String): Result<FirebaseUser> {
        val firebaseAuth = auth
            ?: return Result.failure(IllegalStateException("Firebase is not configured yet. Add google-services.json to enable sign-in."))
        return runCatching {
            val result = firebaseAuth.signInWithEmailAndPassword(email.trim(), password).await()
            result.user ?: error("Sign-in did not return an account.")
        }
    }

    suspend fun registerWithEmail(
        displayName: String,
        email: String,
        password: String,
        selectedClass: String,
        board: String
    ): Result<FirebaseUser> {
        val firebaseAuth = auth
            ?: return Result.failure(IllegalStateException("Firebase is not configured yet. Add google-services.json to enable registration."))
        return runCatching {
            val result = firebaseAuth.createUserWithEmailAndPassword(email.trim(), password).await()
            val user = result.user ?: error("Registration did not return an account.")
            ensureProfile(user.uid, displayName.trim().take(80), email.trim(), selectedClass, board)
            user
        }
    }

    fun signOut() {
        auth?.signOut()
    }

    suspend fun ensureProfile(
        uid: String,
        displayName: String,
        email: String,
        selectedClass: String,
        board: String
    ) {
        val db = firestore ?: return
        runCatching {
            val ref = db.collection("conan_profiles").document(uid)
            val snap = ref.get().await()
            if (!snap.exists()) {
                ref.set(
                    mapOf(
                        "uid" to uid,
                        "displayName" to displayName.ifBlank { "Student" }.take(80),
                        "email" to email.take(120),
                        "selectedClass" to selectedClass,
                        "board" to board,
                        "themePreference" to "midnight",
                        "preferredModel" to NeuroConfig.TIER_AUTO,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    ),
                    SetOptions.merge()
                ).await()
            }
        }.onFailure {
            SafeLog.w("FirebaseNeuroRepo", "Profile sync skipped: ${it.javaClass.simpleName}")
        }
    }

    suspend fun syncConversation(
        conversationId: String,
        title: String,
        preview: String,
        selectedClass: String,
        modelTier: String,
        messageCount: Int
    ): Boolean {
        val db = firestore ?: return false
        val uid = currentUser?.uid ?: return false
        return runCatching {
            val nowIso = Instant.now().toString()
            db.collection("conan_conversations").document(conversationId).set(
                mapOf(
                    "id" to conversationId,
                    "userId" to uid,
                    "title" to title.take(100),
                    "lastMessagePreview" to preview.take(180),
                    "messageCount" to messageCount.coerceAtLeast(0),
                    "selectedClass" to selectedClass,
                    "model" to modelTier,
                    "updatedAtIso" to nowIso,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                ),
                SetOptions.merge()
            ).await()
            true
        }.getOrElse {
            SafeLog.w("FirebaseNeuroRepo", "Conversation sync failed: ${it.javaClass.simpleName}")
            false
        }
    }

    suspend fun submitParentalConsentRequest(parentEmail: String): Result<String> {
        val db = firestore
            ?: return Result.failure(IllegalStateException("Cloud sync unavailable until Firebase is configured."))
        val user = currentUser
            ?: return Result.failure(IllegalStateException("Please sign in first."))
        val consentId = "pc_${UUID.randomUUID().toString().replace("-", "").take(18)}"
        val nowIso = Instant.now().toString()
        return runCatching {
            db.collection("parental_consents").document(consentId).set(
                mapOf(
                    "consentId" to consentId,
                    "childUid" to user.uid,
                    "childDisplayName" to (user.displayName ?: "Student").take(80),
                    "parentEmail" to parentEmail.trim().take(120),
                    "parentConfirmedAdult" to false,
                    "verificationMethod" to "adult_email_auth_match",
                    "status" to "pending",
                    "purposeSummary" to "Educational AI assistance and cloud study sync on CONAN NEURO under DPDP Act 2023.",
                    "createdAtIso" to nowIso,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            consentId
        }
    }

    suspend fun submitAccountDeletionRequest(reason: String): Result<String> {
        val db = firestore
            ?: return Result.failure(IllegalStateException("Cloud sync unavailable until Firebase is configured."))
        val user = currentUser
            ?: return Result.failure(IllegalStateException("Please sign in first."))
        val requestId = "del_${UUID.randomUUID().toString().replace("-", "").take(18)}"
        return runCatching {
            db.collection("deletion_requests").document(requestId).set(
                mapOf(
                    "requestId" to requestId,
                    "userId" to user.uid,
                    "email" to (user.email ?: "").take(120),
                    "reason" to reason.ifBlank { "User requested account deletion from CONAN NEURO" }.take(240),
                    "status" to "requested",
                    "createdAtIso" to Instant.now().toString(),
                    "createdAt" to FieldValue.serverTimestamp()
                )
            ).await()
            requestId
        }
    }
}
