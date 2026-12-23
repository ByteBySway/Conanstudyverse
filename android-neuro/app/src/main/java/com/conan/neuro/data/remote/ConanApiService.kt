package com.conan.neuro.data.remote

import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

/**
 * Retrofit service mapped strictly to verified CONAN AI backend endpoints:
 * - api/_server/createApiApp.js
 * - api/_server/conanAiRoutes.js
 * - api/_server/conanLearnRoutes.js
 * - api/_server/billingRoutes.js
 */
interface ConanApiService {

    @GET("api/health")
    suspend fun getHealth(): HealthResponse

    @GET("api/conan/models")
    suspend fun getModels(): ModelsResponse

    @GET("api/conan/pricing")
    suspend fun getPricing(): PricingResponse

    @GET("api/conan/guest-status")
    suspend fun getGuestStatus(): GuestStatusResponse

    @POST("api/conan/refine-voice")
    suspend fun refineVoice(@Body request: RefineVoiceRequest): RefineVoiceResponse

    @POST("api/conan/learn/teach")
    suspend fun learnTeach(@Body request: LearnTeachRequest): LearnTeachResponse

    @GET("api/conan/learn/voice-status")
    suspend fun getVoiceStatus(): VoiceStatusResponse

    @POST("api/conan/learn/tts")
    suspend fun synthesizeSpeech(@Body request: LearnTtsRequest): LearnTtsResponse

    @POST("api/billing/status")
    suspend fun getBillingStatus(): BillingStatusResponse
}
