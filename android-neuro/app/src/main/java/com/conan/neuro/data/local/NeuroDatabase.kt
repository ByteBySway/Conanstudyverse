package com.conan.neuro.data.local

import androidx.room.Database
import androidx.room.RoomDatabase

@Database(
    entities = [
        ConversationEntity::class,
        MessageEntity::class,
        MemoryEntryEntity::class,
        ConsentLogEntity::class
    ],
    version = 1,
    exportSchema = false
)
abstract class NeuroDatabase : RoomDatabase() {
    abstract fun conversationDao(): ConversationDao
    abstract fun messageDao(): MessageDao
    abstract fun memoryDao(): MemoryDao
    abstract fun consentLogDao(): ConsentLogDao
}
