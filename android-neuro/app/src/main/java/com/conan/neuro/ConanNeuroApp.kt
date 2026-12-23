package com.conan.neuro

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import dagger.hilt.android.HiltAndroidApp

@HiltAndroidApp
class ConanNeuroApp : Application() {

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
    }

    private fun createNotificationChannels() {
        val manager = getSystemService(NotificationManager::class.java) ?: return

        val overlayChannel = NotificationChannel(
            CHANNEL_OVERLAY,
            getString(R.string.overlay_channel_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = getString(R.string.overlay_channel_desc)
            setShowBadge(false)
        }

        val visionChannel = NotificationChannel(
            CHANNEL_VISION,
            getString(R.string.vision_channel_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = getString(R.string.vision_channel_desc)
            setShowBadge(false)
        }

        manager.createNotificationChannel(overlayChannel)
        manager.createNotificationChannel(visionChannel)
    }

    companion object {
        const val CHANNEL_OVERLAY = "neuro_overlay_channel"
        const val CHANNEL_VISION = "neuro_vision_channel"
    }
}
