package com.conan.neuro.ui.screens

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.conan.neuro.core.config.NeuroConfig
import com.conan.neuro.core.theme.ElectricBlue
import com.conan.neuro.core.theme.ThemeMode
import com.conan.neuro.data.local.ConversationEntity
import com.conan.neuro.data.local.MemoryEntryEntity
import com.conan.neuro.data.local.MessageEntity
import com.conan.neuro.ui.components.GlassCard
import com.conan.neuro.ui.viewmodel.NeuroUiState

// 10. Conversation History Screen
@Composable
fun HistoryScreen(
    conversations: List<ConversationEntity>,
    onOpenConversation: (String) -> Unit,
    onRename: (String, String) -> Unit,
    onDelete: (String) -> Unit
) {
    var renaming by remember { mutableStateOf<ConversationEntity?>(null) }
    var renameText by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Text("Conversation History", style = MaterialTheme.typography.headlineMedium) }
        if (conversations.isEmpty()) {
            item {
                GlassCard(modifier = Modifier.fillMaxWidth()) {
                    Text("No saved conversations yet.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        items(conversations, key = { it.id }) { conv ->
            GlassCard(modifier = Modifier.fillMaxWidth().clickable { onOpenConversation(conv.id) }) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(conv.title, style = MaterialTheme.typography.titleMedium, maxLines = 1)
                        Text(
                            "${conv.messageCount} messages · ${if (conv.syncedToCloud) "Synced" else "Local"}",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(onClick = {
                        renaming = conv
                        renameText = conv.title
                    }) { Icon(Icons.Outlined.Edit, contentDescription = "Rename") }
                    IconButton(onClick = { onDelete(conv.id) }) {
                        Icon(Icons.Outlined.DeleteOutline, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
    }

    renaming?.let { conv ->
        AlertDialog(
            onDismissRequest = { renaming = null },
            title = { Text("Rename conversation") },
            text = {
                OutlinedTextField(value = renameText, onValueChange = { renameText = it }, singleLine = true)
            },
            confirmButton = {
                TextButton(onClick = {
                    onRename(conv.id, renameText)
                    renaming = null
                }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { renaming = null }) { Text("Cancel") } }
        )
    }
}

// 11. Search Screen
@Composable
fun SearchScreen(
    query: String,
    results: Pair<List<ConversationEntity>, List<MessageEntity>>,
    onQueryChange: (String) -> Unit,
    onOpenConversation: (String) -> Unit
) {
    Column(
        modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Search", style = MaterialTheme.typography.headlineMedium)
        OutlinedTextField(
            value = query,
            onValueChange = onQueryChange,
            placeholder = { Text("Search conversations & notes…") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(results.first, key = { "c_${it.id}" }) { conv ->
                GlassCard(modifier = Modifier.fillMaxWidth().clickable { onOpenConversation(conv.id) }) {
                    Text(conv.title, style = MaterialTheme.typography.titleMedium)
                    Text(conv.lastMessagePreview, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
                }
            }
            items(results.second, key = { "m_${it.id}" }) { msg ->
                GlassCard(modifier = Modifier.fillMaxWidth().clickable { onOpenConversation(msg.conversationId) }) {
                    Text(msg.role.uppercase(), style = MaterialTheme.typography.labelSmall, color = ElectricBlue)
                    Text(msg.content, style = MaterialTheme.typography.bodyMedium, maxLines = 3)
                }
            }
        }
    }
}

// 12. User Profile Screen
@Composable
fun ProfileScreen(
    uiState: NeuroUiState,
    onNavigate: (String) -> Unit,
    onSignOut: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Profile", style = MaterialTheme.typography.headlineMedium)
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(uiState.userName ?: "Guest Learner", style = MaterialTheme.typography.titleLarge)
                Text(
                    uiState.userEmail ?: "Not signed in",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    "Class: ${uiState.selectedClass} · ${uiState.selectedBoard} · Plan: ${uiState.currentPlanId}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = ElectricBlue
                )
            }
        }
        listOf(
            "settings" to "Settings & Appearance",
            "privacy" to "Privacy Dashboard & Memory (DPDP)",
            "permissions" to "Permissions Manager",
            "history" to "Conversation History",
            "subscription" to "Plans & Subscription"
        ).forEach { (route, label) ->
            GlassCard(modifier = Modifier.fillMaxWidth().clickable { onNavigate(route) }) {
                Text(label, style = MaterialTheme.typography.titleMedium)
            }
        }
        if (uiState.isSignedIn) {
            OutlinedButton(onClick = onSignOut, modifier = Modifier.fillMaxWidth()) {
                Text("Sign Out")
            }
        } else {
            Button(onClick = { onNavigate("login") }, modifier = Modifier.fillMaxWidth()) {
                Text("Sign In / Sync Account")
            }
        }
    }
}

// 13. Settings Screen
@Composable
fun SettingsScreen(
    uiState: NeuroUiState,
    onThemeChange: (ThemeMode) -> Unit,
    onClassBoardChange: (String, String) -> Unit,
    onTtsRateChange: (Float) -> Unit,
    onCheckHealth: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("Settings", style = MaterialTheme.typography.headlineMedium)

        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Theme", style = MaterialTheme.typography.titleMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ThemeMode.entries.forEach { mode ->
                        OutlinedButton(onClick = { onThemeChange(mode) }) {
                            Text(mode.name, color = if (uiState.themeMode == mode) ElectricBlue else MaterialTheme.colorScheme.onSurface)
                        }
                    }
                }
            }
        }

        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Voice Speech Rate: ${"%.1f".format(uiState.ttsRate)}x", style = MaterialTheme.typography.titleMedium)
                Slider(value = uiState.ttsRate, onValueChange = onTtsRateChange, valueRange = 0.6f..1.6f)
            }
        }

        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Study Profile", style = MaterialTheme.typography.titleMedium)
                Text("Active: ${uiState.selectedClass} · ${uiState.selectedBoard}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Class 10", "Class 12", "Competitive Exams").forEach { cls ->
                        OutlinedButton(onClick = { onClassBoardChange(cls, uiState.selectedBoard) }) {
                            Text(cls.replace(" Exams", ""), maxLines = 1)
                        }
                    }
                }
            }
        }

        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Backend Connection", style = MaterialTheme.typography.titleMedium)
                Text(
                    uiState.health?.let { "Reachable · AI ready: ${it.aiConfigured} · ${it.buildRevision}" }
                        ?: "Checking https://conanstudy.co.in/api/health…",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                TextButton(onClick = onCheckHealth) { Text("Re-check connection") }
            }
        }
    }
}

// 14. Privacy Dashboard & Memory Controls (DPDP Act 2023 & Rules 2025 ready)
@Composable
fun PrivacyDashboardScreen(
    uiState: NeuroUiState,
    memories: List<MemoryEntryEntity>,
    onToggleCloudSync: (Boolean) -> Unit,
    onToggleVoiceRefine: (Boolean) -> Unit,
    onAddMemory: (String, String) -> Unit,
    onDeleteMemory: (String) -> Unit,
    onSubmitParentalConsent: (String) -> Unit,
    onExportData: () -> Unit,
    onWipeAllData: () -> Unit
) {
    var parentEmail by remember { mutableStateOf("") }
    var memLabel by remember { mutableStateOf("") }
    var memValue by remember { mutableStateOf("") }
    var confirmWipe by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("Privacy Dashboard", style = MaterialTheme.typography.headlineMedium)
        Text(
            "Designed for transparency under India's DPDP Act 2023 (version ${NeuroConfig.PRIVACY_POLICY_VERSION}). Independent legal review is recommended before public release.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Consent Controls", style = MaterialTheme.typography.titleMedium)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Cloud conversation sync", modifier = Modifier.weight(1f))
                    Switch(checked = uiState.consentCloudSync, onCheckedChange = onToggleCloudSync)
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Server-side voice wording refinement", modifier = Modifier.weight(1f))
                    Switch(checked = uiState.consentVoiceRefinement, onCheckedChange = onToggleVoiceRefine)
                }
            }
        }

        if (uiState.ageGroup == "under_18") {
            GlassCard(modifier = Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Verifiable Parental Consent", style = MaterialTheme.typography.titleMedium)
                    Text("Status: ${uiState.parentalConsentStatus}", color = ElectricBlue)
                    OutlinedTextField(
                        value = parentEmail,
                        onValueChange = { parentEmail = it },
                        label = { Text("Parent / Guardian email") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Button(onClick = { onSubmitParentalConsent(parentEmail) }, enabled = parentEmail.contains("@")) {
                        Text("Record Consent Request")
                    }
                }
            }
        }

        // User-controlled memory review & deletion
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("NEURO Memory (${memories.size})", style = MaterialTheme.typography.titleMedium)
                OutlinedTextField(
                    value = memLabel,
                    onValueChange = { memLabel = it },
                    label = { Text("Label (e.g. Exam goal)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = memValue,
                    onValueChange = { memValue = it },
                    label = { Text("Saved note") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedButton(onClick = {
                    onAddMemory(memLabel, memValue)
                    memLabel = ""
                    memValue = ""
                }) { Text("Save Memory") }
                memories.forEach { entry ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(entry.label, style = MaterialTheme.typography.bodyLarge)
                            Text(entry.value, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        IconButton(onClick = { onDeleteMemory(entry.id) }) {
                            Icon(Icons.Outlined.DeleteOutline, contentDescription = "Delete memory")
                        }
                    }
                }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = onExportData, modifier = Modifier.weight(1f)) { Text("Export Data") }
            Button(
                onClick = { confirmWipe = true },
                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                modifier = Modifier.weight(1f)
            ) { Text("Delete All Data") }
        }

        uiState.exportedJsonPreview?.let { json ->
            GlassCard(modifier = Modifier.fillMaxWidth()) {
                Text(json, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }

    if (confirmWipe) {
        AlertDialog(
            onDismissRequest = { confirmWipe = false },
            title = { Text("Delete local data & request account removal?") },
            text = { Text("This clears all local chats, memories, and consents on this device and submits a deletion request if signed in.") },
            confirmButton = {
                TextButton(onClick = {
                    confirmWipe = false
                    onWipeAllData()
                }) { Text("Confirm Delete", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { confirmWipe = false }) { Text("Cancel") } }
        )
    }
}

// 15. Permissions Manager Screen
@Composable
fun PermissionsManagerScreen() {
    val context = LocalContext.current
    val hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    val hasOverlay = Settings.canDrawOverlays(context)
    val hasNotif = if (Build.VERSION.SDK_INT >= 33) {
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    } else true

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Permissions Manager", style = MaterialTheme.typography.headlineMedium)
        Text("CONAN NEURO never activates microphone, overlay, or screen sharing without your permission.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)

        PermissionRow("Microphone", if (hasMic) "Granted" else "Not granted") {
            context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))
        }
        PermissionRow("Floating Overlay (Display over apps)", if (hasOverlay) "Granted" else "Not granted") {
            context.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}")))
        }
        PermissionRow("Notifications", if (hasNotif) "Granted" else "Not granted") {
            context.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName))
        }
        PermissionRow("Screen Capture (MediaProjection)", "Requested per session only") {
            // No permanent background grant exists on Android
        }
    }
}

@Composable
private fun PermissionRow(title: String, status: String, onManage: () -> Unit) {
    GlassCard(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Text(status, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            TextButton(onClick = onManage) { Text("Manage") }
        }
    }
}

// 16. Subscription-Ready Screen
@Composable
fun SubscriptionScreen(uiState: NeuroUiState, onRefresh: () -> Unit) {
    val context = LocalContext.current
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Plans & Access", style = MaterialTheme.typography.headlineMedium)
        Text(
            "Current tier: ${uiState.currentPlanId}. Live INR plans are fetched directly from GET /api/conan/pricing.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        if (uiState.plans.isEmpty()) {
            GlassCard(modifier = Modifier.fillMaxWidth()) {
                Text("Could not load live plans yet. Check your connection.")
                TextButton(onClick = onRefresh) { Text("Retry") }
            }
        } else {
            uiState.plans.forEach { plan ->
                GlassCard(modifier = Modifier.fillMaxWidth()) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(plan.name.ifBlank { plan.id }, style = MaterialTheme.typography.titleMedium)
                        Text("₹${plan.priceInr} · ${plan.validityDays} days · ${plan.dailyTurnLimit} turns/day", color = ElectricBlue)
                        if (plan.description.isNotBlank()) {
                            Text(plan.description, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }
        Spacer(modifier = Modifier.height(6.dp))
        Button(
            onClick = {
                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://conanstudy.co.in/")))
            },
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Manage Plan on conanstudy.co.in")
        }
    }
}
