package com.conan.neuro.data.local

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "conversations")
data class ConversationEntity(
    @PrimaryKey val id: String,
    val title: String,
    val lastMessagePreview: String,
    val selectedClass: String,
    val modelTier: String,
    val messageCount: Int = 0,
    val syncedToCloud: Boolean = false,
    val createdAtMs: Long,
    val updatedAtMs: Long
)

@Entity(
    tableName = "messages",
    foreignKeys = [
        ForeignKey(
            entity = ConversationEntity::class,
            parentColumns = ["id"],
            childColumns = ["conversationId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("conversationId")]
)
data class MessageEntity(
    @PrimaryKey val id: String,
    val conversationId: String,
    val role: String, // "user" | "assistant"
    val content: String,
    val attachmentName: String? = null,
    val createdAtMs: Long
)

@Entity(tableName = "memory_entries")
data class MemoryEntryEntity(
    @PrimaryKey val id: String,
    val label: String,
    val value: String,
    val category: String, // "preference" | "study_note" | "saved_fact"
    val updatedAtMs: Long
)

@Entity(tableName = "consent_logs")
data class ConsentLogEntity(
    @PrimaryKey val id: String,
    val category: String,
    val granted: Boolean,
    val policyVersion: String,
    val timestampMs: Long
)
