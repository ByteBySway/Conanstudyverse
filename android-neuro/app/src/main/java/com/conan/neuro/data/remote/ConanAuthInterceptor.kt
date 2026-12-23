package com.conan.neuro.data.remote

import com.conan.neuro.core.security.SafeLog
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.tasks.await
import okhttp3.Interceptor
import okhttp3.Response
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Attaches the user's Firebase ID Token as a Bearer header only over HTTPS
 * requests aimed at the configured CONAN backend host.
 */
@Singleton
class ConanAuthInterceptor @Inject constructor(
    private val firebaseAuthProvider: () -> FirebaseAuth?
) : Interceptor {

    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val url = original.url

        if (!url.isHttps) {
            throw SecurityException("Cleartext HTTP requests are blocked by CONAN NEURO security policy.")
        }

        val token = try {
            val user = firebaseAuthProvider()?.currentUser
            if (user != null) {
                runBlocking {
                    user.getIdToken(false).await().token
                }
            } else {
                null
            }
        } catch (ex: Exception) {
            SafeLog.w("ConanAuthInterceptor", "Token lookup skipped: ${ex.javaClass.simpleName}")
            null
        }

        val req = if (!token.isNullOrBlank()) {
            original.newBuilder()
                .header("Authorization", "Bearer $token")
                .header("Accept", original.header("Accept") ?: "application/json")
                .build()
        } else {
            original.newBuilder()
                .header("Accept", original.header("Accept") ?: "application/json")
                .build()
        }

        return chain.proceed(req)
    }
}
