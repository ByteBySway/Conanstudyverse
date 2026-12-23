package com.conan.neuro.data.remote

import com.conan.neuro.core.config.NeuroConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.flowOn
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.Call
import okhttp3.Callback
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.IOException
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Streams Server-Sent Events (SSE) from the verified POST /api/conan/chat endpoint.
 * Cancelling the Flow immediately cancels the underlying OkHttp call so users can
 * interrupt generation cleanly at any time.
 */
@Singleton
class ConanChatStreamClient @Inject constructor(
    private val okHttpClient: OkHttpClient,
    private val json: Json
) {
    fun streamChat(requestDto: ChatRequestDto): Flow<ChatStreamEvent> = callbackFlow {
        val bodyJson = json.encodeToString(requestDto)
        val mediaType = "application/json; charset=utf-8".toMediaType()
        val request = Request.Builder()
            .url("${NeuroConfig.apiBaseUrl}api/conan/chat")
            .header("Accept", "text/event-stream")
            .post(bodyJson.toRequestBody(mediaType))
            .build()

        val call = okHttpClient.newCall(request)

        call.enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                if (!call.isCanceled()) {
                    trySend(
                        ChatStreamEvent(
                            error = "Could not reach CONAN AI. Check your internet connection and retry."
                        )
                    )
                }
                close()
            }

            override fun onResponse(call: Call, response: Response) {
                response.use { res ->
                    if (!res.isSuccessful) {
                        val rawError = runCatching { res.body?.string().orEmpty() }.getOrDefault("")
                        val parsedMsg = runCatching {
                            json.decodeFromString<ChatStreamEvent>(rawError).error
                        }.getOrNull()
                        val userMsg = when {
                            !parsedMsg.isNullOrBlank() -> parsedMsg
                            res.code == 401 -> "Your session expired. Please sign in again."
                            res.code == 429 -> "Daily study limit reached or sending too quickly. Please try again later."
                            res.code == 503 -> "CONAN AI is temporarily unavailable. Please try again shortly."
                            else -> "Unable to complete request (HTTP ${res.code})."
                        }
                        trySend(ChatStreamEvent(error = userMsg))
                        close()
                        return
                    }

                    val source = res.body?.source()
                    if (source == null) {
                        trySend(ChatStreamEvent(error = "Empty response from CONAN AI."))
                        close()
                        return
                    }

                    try {
                        while (!call.isCanceled() && !source.exhausted()) {
                            val line = source.readUtf8Line() ?: break
                            val trimmed = line.trim()
                            if (trimmed.startsWith("data:")) {
                                val payload = trimmed.removePrefix("data:").trim()
                                if (payload.isNotEmpty() && payload != "[DONE]") {
                                    runCatching {
                                        json.decodeFromString<ChatStreamEvent>(payload)
                                    }.onSuccess { event ->
                                        trySend(event)
                                    }
                                }
                            }
                        }
                    } catch (ex: IOException) {
                        if (!call.isCanceled()) {
                            trySend(ChatStreamEvent(error = "Stream interrupted. Tap Regenerate to retry."))
                        }
                    } finally {
                        close()
                    }
                }
            }
        })

        awaitClose {
            call.cancel()
        }
    }.flowOn(Dispatchers.IO)
}
