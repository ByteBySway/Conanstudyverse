package com.conan.neuro.di

import android.content.Context
import androidx.room.Room
import com.conan.neuro.BuildConfig
import com.conan.neuro.core.config.NeuroConfig
import com.conan.neuro.data.firebase.FirebaseNeuroRepository
import com.conan.neuro.data.local.ConsentLogDao
import com.conan.neuro.data.local.ConversationDao
import com.conan.neuro.data.local.MemoryDao
import com.conan.neuro.data.local.MessageDao
import com.conan.neuro.data.local.NeuroDatabase
import com.conan.neuro.data.remote.ConanApiService
import com.conan.neuro.data.remote.ConanAuthInterceptor
import com.jakewharton.retrofit2.converter.kotlinx.serialization.asConverterFactory
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import java.util.concurrent.TimeUnit
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModule {

    @Provides
    @Singleton
    fun provideJson(): Json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        encodeDefaults = true
    }

    @Provides
    @Singleton
    fun provideAuthInterceptor(
        firebaseRepo: FirebaseNeuroRepository
    ): ConanAuthInterceptor = ConanAuthInterceptor { firebaseRepo.auth }

    @Provides
    @Singleton
    fun provideOkHttpClient(
        authInterceptor: ConanAuthInterceptor
    ): OkHttpClient {
        val builder = OkHttpClient.Builder()
            .addInterceptor(authInterceptor)
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(90, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)

        // Never log Authorization headers or bodies in release builds
        if (BuildConfig.DEBUG) {
            val logging = HttpLoggingInterceptor().apply {
                redactHeader("Authorization")
                level = HttpLoggingInterceptor.Level.BASIC
            }
            builder.addInterceptor(logging)
        }
        return builder.build()
    }

    @Provides
    @Singleton
    fun provideRetrofit(okHttpClient: OkHttpClient, json: Json): Retrofit {
        val contentType = "application/json".toMediaType()
        return Retrofit.Builder()
            .baseUrl(NeuroConfig.apiBaseUrl)
            .client(okHttpClient)
            .addConverterFactory(json.asConverterFactory(contentType))
            .build()
    }

    @Provides
    @Singleton
    fun provideConanApiService(retrofit: Retrofit): ConanApiService =
        retrofit.create(ConanApiService::class.java)

    @Provides
    @Singleton
    fun provideDatabase(@ApplicationContext context: Context): NeuroDatabase =
        Room.databaseBuilder(context, NeuroDatabase::class.java, "conan_neuro.db")
            .fallbackToDestructiveMigration()
            .build()

    @Provides
    fun provideConversationDao(db: NeuroDatabase): ConversationDao = db.conversationDao()

    @Provides
    fun provideMessageDao(db: NeuroDatabase): MessageDao = db.messageDao()

    @Provides
    fun provideMemoryDao(db: NeuroDatabase): MemoryDao = db.memoryDao()

    @Provides
    fun provideConsentLogDao(db: NeuroDatabase): ConsentLogDao = db.consentLogDao()
}
