package com.conan.neuro.engine.command

import android.app.SearchManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.AlarmClock
import android.provider.Settings
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

data class PendingCommand(
    val id: String,
    val label: String,
    val description: String,
    val requiresConfirmation: Boolean,
    val action: CommandAction
)

sealed interface CommandAction {
    data class OpenApp(val packageName: String, val appLabel: String) : CommandAction
    data class WebSearch(val query: String) : CommandAction
    data class SetAlarm(val message: String, val hour: Int, val minute: Int) : CommandAction
    data class PrepareSms(val body: String) : CommandAction
    data class OpenSettings(val settingsAction: String) : CommandAction
    data class NavigateInApp(val route: String) : CommandAction
}

/**
 * Parses safe, user-initiated device commands.
 * Sensitive actions (preparing messages, setting alarms, opening external apps)
 * ALWAYS set requiresConfirmation = true and NEVER silently transmit messages.
 */
@Singleton
class NeuroCommandEngine @Inject constructor(
    @ApplicationContext private val context: Context
) {
    fun parseCommand(rawInput: String): PendingCommand? {
        val input = rawInput.trim()
        val lower = input.lowercase()

        when {
            lower.startsWith("search ") || lower.startsWith("google ") -> {
                val query = input.substringAfter(" ").trim()
                if (query.isNotBlank()) {
                    return PendingCommand(
                        id = "search_${query.hashCode()}",
                        label = "Search web",
                        description = "Open your browser/search app for \"$query\".",
                        requiresConfirmation = true,
                        action = CommandAction.WebSearch(query)
                    )
                }
            }
            lower.startsWith("open settings") || lower.contains("wifi settings") -> {
                val target = if (lower.contains("wifi")) Settings.ACTION_WIFI_SETTINGS else Settings.ACTION_SETTINGS
                return PendingCommand(
                    id = "settings_${target.hashCode()}",
                    label = "Open Android Settings",
                    description = "Navigate to system settings.",
                    requiresConfirmation = false,
                    action = CommandAction.OpenSettings(target)
                )
            }
            lower.startsWith("remind me") || lower.startsWith("set alarm") -> {
                return PendingCommand(
                    id = "alarm_${input.hashCode()}",
                    label = "Prepare reminder alarm",
                    description = "Open your Clock app pre-filled with \"$input\".",
                    requiresConfirmation = true,
                    action = CommandAction.SetAlarm(input.take(80), 7, 0)
                )
            }
            lower.startsWith("message ") || lower.startsWith("text ") || lower.startsWith("prepare message") -> {
                return PendingCommand(
                    id = "sms_${input.hashCode()}",
                    label = "Prepare draft message",
                    description = "Opens your messaging app with a draft — never sends automatically.",
                    requiresConfirmation = true,
                    action = CommandAction.PrepareSms(input.take(300))
                )
            }
            lower.startsWith("open ") -> {
                val appName = input.substringAfter(" ").trim()
                val match = findLaunchableApp(appName)
                if (match != null) {
                    return PendingCommand(
                        id = "app_${match.first}",
                        label = "Open ${match.second}",
                        description = "Launch installed app ${match.second}.",
                        requiresConfirmation = true,
                        action = CommandAction.OpenApp(match.first, match.second)
                    )
                }
            }
            lower.contains("go to vision") || lower.contains("screen assistant") -> {
                return PendingCommand(
                    id = "nav_vision",
                    label = "Open NEURO Vision",
                    description = "Switch to screen assistant.",
                    requiresConfirmation = false,
                    action = CommandAction.NavigateInApp("vision")
                )
            }
            lower.contains("go to privacy") || lower.contains("privacy dashboard") -> {
                return PendingCommand(
                    id = "nav_privacy",
                    label = "Open Privacy Dashboard",
                    description = "Review permissions, consents, and data controls.",
                    requiresConfirmation = false,
                    action = CommandAction.NavigateInApp("privacy")
                )
            }
        }
        return null
    }

    fun execute(command: PendingCommand): Boolean {
        return runCatching {
            val intent = when (val a = command.action) {
                is CommandAction.OpenApp -> context.packageManager.getLaunchIntentForPackage(a.packageName)
                is CommandAction.WebSearch -> Intent(Intent.ACTION_WEB_SEARCH).apply {
                    putExtra(SearchManager.QUERY, a.query)
                }
                is CommandAction.SetAlarm -> Intent(AlarmClock.ACTION_SET_ALARM).apply {
                    putExtra(AlarmClock.EXTRA_MESSAGE, a.message)
                    putExtra(AlarmClock.EXTRA_HOUR, a.hour)
                    putExtra(AlarmClock.EXTRA_MINUTES, a.minute)
                    putExtra(AlarmClock.EXTRA_SKIP_UI, false)
                }
                is CommandAction.PrepareSms -> Intent(Intent.ACTION_SENDTO).apply {
                    data = Uri.parse("smsto:")
                    putExtra("sms_body", a.body)
                }
                is CommandAction.OpenSettings -> Intent(a.settingsAction)
                is CommandAction.NavigateInApp -> return true
            }
            if (intent != null) {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(intent)
                true
            } else {
                false
            }
        }.getOrDefault(false)
    }

    private fun findLaunchableApp(query: String): Pair<String, String>? {
        val normalized = query.lowercase()
        val pm = context.packageManager
        val mainIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = pm.queryIntentActivities(mainIntent, 0)
        return apps.firstOrNull {
            val label = it.loadLabel(pm).toString().lowercase()
            label == normalized || label.contains(normalized)
        }?.let {
            it.activityInfo.packageName to it.loadLabel(pm).toString()
        }
    }
}
