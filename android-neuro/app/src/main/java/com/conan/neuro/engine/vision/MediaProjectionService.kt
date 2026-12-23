package com.conan.neuro.engine.vision

import android.app.Activity
import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Base64
import android.util.DisplayMetrics
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import com.conan.neuro.ConanNeuroApp
import com.conan.neuro.MainActivity
import com.conan.neuro.R
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.io.ByteArrayOutputStream

data class ScreenShareState(
    val isSharing: Boolean = false,
    val lastCapturedBitmap: Bitmap? = null,
    val lastCapturedBase64: String? = null,
    val lastCaptureTimestampMs: Long = 0L,
    val statusMessage: String = "Screen context is off."
)

/**
 * Singleton state holder updated strictly by user-authorised MediaProjectionService.
 * Frames are captured ONLY on explicit user tap — never continuously uploaded.
 */
object ScreenCaptureSession {
    private val _state = MutableStateFlow(ScreenShareState())
    val state: StateFlow<ScreenShareState> = _state.asStateFlow()

    var pendingCaptureRequest: ((Boolean) -> Unit)? = null

    fun update(block: (ScreenShareState) -> ScreenShareState) {
        _state.value = block(_state.value)
    }

    fun clear() {
        _state.value = ScreenShareState()
    }
}

class MediaProjectionService : Service() {

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED)
                @Suppress("DEPRECATION")
                val resultData = intent.getParcelableExtra<Intent>(EXTRA_RESULT_DATA)
                if (resultCode != Activity.RESULT_OK || resultData == null) {
                    stopSelf()
                    return START_NOT_STICKY
                }
                startForeground(NOTIFICATION_ID, buildNotification())
                val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                val projection = mgr.getMediaProjection(resultCode, resultData)
                if (projection == null) {
                    stopSelf()
                    return START_NOT_STICKY
                }
                projection.registerCallback(object : MediaProjection.Callback() {
                    override fun onStop() {
                        cleanup()
                        stopSelf()
                    }
                }, Handler(Looper.getMainLooper()))
                mediaProjection = projection
                ScreenCaptureSession.update {
                    it.copy(
                        isSharing = true,
                        statusMessage = "Authorised screen session active. Tap Analyse Screen to capture one frame."
                    )
                }
            }

            ACTION_CAPTURE_ONCE -> captureSingleFrame()

            ACTION_STOP -> {
                cleanup()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
            }
        }
        return START_NOT_STICKY
    }

    private fun captureSingleFrame() {
        val projection = mediaProjection ?: run {
            ScreenCaptureSession.update { it.copy(statusMessage = "Screen sharing is not active.") }
            return
        }

        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        wm.defaultDisplay.getRealMetrics(metrics)
        // Downscale modestly for fast mid-range phone memory efficiency
        val width = (metrics.widthPixels / 2).coerceAtLeast(360)
        val height = (metrics.heightPixels / 2).coerceAtLeast(640)
        val density = metrics.densityDpi

        val reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
        imageReader = reader
        virtualDisplay?.release()
        virtualDisplay = projection.createVirtualDisplay(
            "ConanNeuroSingleFrame",
            width,
            height,
            density,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            reader.surface,
            null,
            Handler(Looper.getMainLooper())
        )

        Handler(Looper.getMainLooper()).postDelayed({
            val image = runCatching { reader.acquireLatestImage() }.getOrNull()
            if (image != null) {
                try {
                    val plane = image.planes[0]
                    val buffer = plane.buffer
                    val pixelStride = plane.pixelStride
                    val rowStride = plane.rowStride
                    val rowPadding = rowStride - pixelStride * width
                    val rawBitmap = Bitmap.createBitmap(
                        width + rowPadding / pixelStride,
                        height,
                        Bitmap.Config.ARGB_8888
                    )
                    rawBitmap.copyPixelsFromBuffer(buffer)
                    val cropped = Bitmap.createBitmap(rawBitmap, 0, 0, width, height)
                    val baos = ByteArrayOutputStream()
                    cropped.compress(Bitmap.CompressFormat.JPEG, 80, baos)
                    val base64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)

                    ScreenCaptureSession.update {
                        it.copy(
                            lastCapturedBitmap = cropped,
                            lastCapturedBase64 = base64,
                            lastCaptureTimestampMs = System.currentTimeMillis(),
                            statusMessage = "Single frame captured locally. Ready to analyse when you confirm."
                        )
                    }
                    ScreenCaptureSession.pendingCaptureRequest?.invoke(true)
                } finally {
                    image.close()
                }
            } else {
                ScreenCaptureSession.pendingCaptureRequest?.invoke(false)
            }
            virtualDisplay?.release()
            virtualDisplay = null
            imageReader?.close()
            imageReader = null
        }, 180L)
    }

    private fun buildNotification(): Notification {
        val openIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )
        val stopIntent = PendingIntent.getService(
            this, 1,
            Intent(this, MediaProjectionService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, ConanNeuroApp.CHANNEL_VISION)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(getString(R.string.vision_notification_title))
            .setContentText(getString(R.string.vision_notification_text))
            .setOngoing(true)
            .setContentIntent(openIntent)
            .addAction(0, "Stop Sharing", stopIntent)
            .build()
    }

    private fun cleanup() {
        virtualDisplay?.release()
        virtualDisplay = null
        imageReader?.close()
        imageReader = null
        mediaProjection?.stop()
        mediaProjection = null
        ScreenCaptureSession.clear()
    }

    override fun onDestroy() {
        cleanup()
        super.onDestroy()
    }

    companion object {
        const val NOTIFICATION_ID = 4202
        const val ACTION_START = "com.conan.neuro.action.PROJECTION_START"
        const val ACTION_CAPTURE_ONCE = "com.conan.neuro.action.PROJECTION_CAPTURE_ONCE"
        const val ACTION_STOP = "com.conan.neuro.action.PROJECTION_STOP"
        const val EXTRA_RESULT_CODE = "result_code"
        const val EXTRA_RESULT_DATA = "result_data"
    }
}
