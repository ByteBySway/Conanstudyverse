package com.conan.neuro.engine.overlay

import android.annotation.SuppressLint
import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import com.conan.neuro.ConanNeuroApp
import com.conan.neuro.MainActivity
import com.conan.neuro.R

/**
 * Permission-based floating NEURO assistant overlay (SYSTEM_ALERT_WINDOW).
 * - Displays a draggable floating bubble
 * - Expands to a compact panel with quick input, return-to-app, and explicit Stop control
 * - Never records audio or captures the screen silently
 */
class NeuroOverlayService : Service() {

    private var windowManager: WindowManager? = null
    private var rootContainer: LinearLayout? = null
    private var expandedPanel: LinearLayout? = null
    private var isExpanded = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }

        if (!Settings.canDrawOverlays(this)) {
            stopSelf()
            return START_NOT_STICKY
        }

        startForeground(NOTIFICATION_ID, buildNotification())
        if (rootContainer == null) {
            attachFloatingBubble()
        }
        return START_NOT_STICKY
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun attachFloatingBubble() {
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        windowManager = wm

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.END
            x = 24
            y = 260
        }

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.END
        }

        val bubble = TextView(this).apply {
            text = "N"
            textSize = 16f
            setTextColor(Color.parseColor("#F3F6FF"))
            gravity = Gravity.CENTER
            val size = (54 * resources.displayMetrics.density).toInt()
            layoutParams = LinearLayout.LayoutParams(size, size)
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor("#081224"))
                setStroke((2 * resources.displayMetrics.density).toInt(), Color.parseColor("#2596FF"))
            }
            contentDescription = "Open CONAN NEURO floating panel"
        }

        val panel = buildExpandedPanel(wm, params)
        panel.visibility = View.GONE
        expandedPanel = panel

        var initialX = 0
        var initialY = 0
        var touchX = 0f
        var touchY = 0f
        var moved = false

        bubble.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    touchX = event.rawX
                    touchY = event.rawY
                    moved = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (touchX - event.rawX).toInt()
                    val dy = (event.rawY - touchY).toInt()
                    if (kotlin.math.abs(dx) > 8 || kotlin.math.abs(dy) > 8) moved = true
                    params.x = (initialX + dx).coerceAtLeast(0)
                    params.y = (initialY + dy).coerceAtLeast(0)
                    wm.updateViewLayout(container, params)
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (!moved) {
                        isExpanded = !isExpanded
                        panel.visibility = if (isExpanded) View.VISIBLE else View.GONE
                        params.flags = if (isExpanded) {
                            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        } else {
                            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        }
                        wm.updateViewLayout(container, params)
                    }
                    true
                }
                else -> false
            }
        }

        container.addView(bubble)
        container.addView(panel)
        rootContainer = container
        wm.addView(container, params)
    }

    private fun buildExpandedPanel(
        wm: WindowManager,
        params: WindowManager.LayoutParams
    ): LinearLayout {
        val density = resources.displayMetrics.density
        val pad = (14 * density).toInt()
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
            layoutParams = LinearLayout.LayoutParams(
                (276 * density).toInt(),
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = (8 * density).toInt()
            }
            background = GradientDrawable().apply {
                cornerRadius = 18 * density
                setColor(Color.parseColor("#081224"))
                setStroke((1 * density).toInt(), Color.parseColor("#332596FF"))
            }

            addView(TextView(context).apply {
                text = "CONAN NEURO"
                textSize = 13f
                setTextColor(Color.parseColor("#F3F6FF"))
            })

            addView(TextView(context).apply {
                text = "Mic & screen stay off until you open an action."
                textSize = 11f
                setTextColor(Color.parseColor("#8C99B3"))
                setPadding(0, (4 * density).toInt(), 0, (10 * density).toInt())
            })

            val quickInput = EditText(context).apply {
                hint = "Ask CONAN NEURO..."
                setHintTextColor(Color.parseColor("#56637D"))
                setTextColor(Color.parseColor("#F3F6FF"))
                textSize = 13f
            }
            addView(quickInput)

            addView(Button(context).apply {
                text = "Open in CONAN NEURO"
                setOnClickListener {
                    val launch = Intent(context, MainActivity::class.java).apply {
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
                        putExtra(EXTRA_QUICK_PROMPT, quickInput.text?.toString().orEmpty().trim())
                    }
                    startActivity(launch)
                    quickInput.setText("")
                    isExpanded = false
                    visibility = View.GONE
                    params.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                    rootContainer?.let { wm.updateViewLayout(it, params) }
                }
            })

            addView(Button(context).apply {
                text = "Open Voice Assistant"
                setOnClickListener {
                    val launch = Intent(context, MainActivity::class.java).apply {
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
                        putExtra(EXTRA_START_ROUTE, "voice")
                    }
                    startActivity(launch)
                }
            })

            addView(Button(context).apply {
                text = "Stop Floating Bubble"
                setOnClickListener {
                    stopForeground(STOP_FOREGROUND_REMOVE)
                    stopSelf()
                }
            })
        }
    }

    private fun buildNotification(): Notification {
        val openIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )
        val stopIntent = PendingIntent.getService(
            this, 2,
            Intent(this, NeuroOverlayService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, ConanNeuroApp.CHANNEL_OVERLAY)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(getString(R.string.overlay_notification_title))
            .setContentText(getString(R.string.overlay_notification_text))
            .setOngoing(true)
            .setContentIntent(openIntent)
            .addAction(0, "Stop", stopIntent)
            .build()
    }

    override fun onDestroy() {
        rootContainer?.let { runCatching { windowManager?.removeView(it) } }
        rootContainer = null
        expandedPanel = null
        super.onDestroy()
    }

    companion object {
        const val NOTIFICATION_ID = 4201
        const val ACTION_STOP = "com.conan.neuro.action.OVERLAY_STOP"
        const val EXTRA_QUICK_PROMPT = "quick_prompt"
        const val EXTRA_START_ROUTE = "start_route"
    }
}
