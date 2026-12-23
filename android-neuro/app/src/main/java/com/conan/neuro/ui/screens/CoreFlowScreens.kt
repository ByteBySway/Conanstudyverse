package com.conan.neuro.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Send
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.conan.neuro.core.theme.ElectricBlue
import com.conan.neuro.core.theme.NeuroViolet
import com.conan.neuro.data.local.ConversationEntity
import com.conan.neuro.ui.components.GlassCard
import com.conan.neuro.ui.components.NeuroAiOrb
import com.conan.neuro.ui.viewmodel.NeuroUiState
import kotlinx.coroutines.delay

// 1. Splash Screen
@Composable
fun SplashScreen(onFinished: () -> Unit) {
    LaunchedEffect(Unit) {
        delay(950)
        onFinished()
    }
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            NeuroAiOrb(size = 132.dp, isActive = true)
            Spacer(modifier = Modifier.height(20.dp))
            Text("CONAN NEURO", style = MaterialTheme.typography.displaySmall, color = MaterialTheme.colorScheme.onBackground)
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                "Intelligence Without Boundaries",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

// 2. Onboarding Screen (with DPDP Act 2023 age-appropriate consent)
@Composable
fun OnboardingScreen(
    onComplete: (ageGroup: String, cloudSync: Boolean) -> Unit,
    onGoLogin: () -> Unit
) {
    var selectedAge by remember { mutableStateOf("adult_18_plus") }
    var cloudSync by remember { mutableStateOf(true) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(24.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Spacer(modifier = Modifier.height(20.dp))
            Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                NeuroAiOrb(size = 120.dp)
            }
            Text(
                "Meet CONAN NEURO",
                style = MaterialTheme.typography.headlineMedium,
                color = MaterialTheme.colorScheme.onBackground,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth()
            )
            Text(
                "Native voice, screen-aware explanations, floating assistance, and study memory — built with explicit user consent.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )

            GlassCard(modifier = Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Privacy & Age Group (DPDP Act 2023)", style = MaterialTheme.typography.titleMedium)
                    Text(
                        "Helps apply appropriate consent safeguards for learners under 18.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        val isAdult = selectedAge == "adult_18_plus"
                        OutlinedButton(
                            onClick = { selectedAge = "adult_18_plus" },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.outlinedButtonColors(
                                containerColor = if (isAdult) ElectricBlue.copy(alpha = 0.16f) else androidx.compose.ui.graphics.Color.Transparent
                            )
                        ) { Text("18 or older") }
                        OutlinedButton(
                            onClick = { selectedAge = "under_18" },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.outlinedButtonColors(
                                containerColor = if (!isAdult) NeuroViolet.copy(alpha = 0.2f) else androidx.compose.ui.graphics.Color.Transparent
                            )
                        ) { Text("Under 18") }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Cloud conversation sync", style = MaterialTheme.typography.bodyLarge)
                            Text(
                                "Optional sync when signed in.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Switch(checked = cloudSync, onCheckedChange = { cloudSync = it })
                    }
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(
                onClick = { onComplete(selectedAge, cloudSync) },
                modifier = Modifier.fillMaxWidth().height(50.dp),
                shape = RoundedCornerShape(14.dp)
            ) {
                Text("Continue to CONAN NEURO")
            }
            TextButton(
                onClick = {
                    onComplete(selectedAge, cloudSync)
                    onGoLogin()
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("I already have a CONAN AI account")
            }
        }
    }
}

// 3. Login Screen
@Composable
fun LoginScreen(
    uiState: NeuroUiState,
    onSignIn: (String, String) -> Unit,
    onGoRegister: () -> Unit,
    onContinueGuest: () -> Unit
) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(24.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Text("Sign in", style = MaterialTheme.typography.displaySmall)
        Spacer(modifier = Modifier.height(6.dp))
        Text(
            if (uiState.isFirebaseConfigured) "Use your CONAN AI account to sync study history and memory."
            else "Firebase Android config (google-services.json) is not bundled yet. You can continue in guest mode and add google-services.json before building.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(modifier = Modifier.height(20.dp))
        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Email address") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(modifier = Modifier.height(12.dp))
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Password") },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth()
        )
        if (!uiState.lastError.isNullOrBlank()) {
            Spacer(modifier = Modifier.height(10.dp))
            Text(uiState.lastError, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
        }
        Spacer(modifier = Modifier.height(18.dp))
        Button(
            onClick = { onSignIn(email, password) },
            enabled = !uiState.authLoading && email.isNotBlank() && password.length >= 6,
            modifier = Modifier.fillMaxWidth().height(50.dp),
            shape = RoundedCornerShape(14.dp)
        ) {
            if (uiState.authLoading) CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
            else Text("Sign In")
        }
        Spacer(modifier = Modifier.height(8.dp))
        TextButton(onClick = onGoRegister, modifier = Modifier.fillMaxWidth()) {
            Text("Create a new account")
        }
        TextButton(onClick = onContinueGuest, modifier = Modifier.fillMaxWidth()) {
            Text("Continue without signing in")
        }
    }
}

// 4. Registration Screen
@Composable
fun RegisterScreen(
    uiState: NeuroUiState,
    onRegister: (String, String, String) -> Unit,
    onBackToLogin: () -> Unit
) {
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(24.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Text("Create Account", style = MaterialTheme.typography.displaySmall)
        Spacer(modifier = Modifier.height(6.dp))
        Text(
            "One account across CONAN AI web and CONAN NEURO Android.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(modifier = Modifier.height(20.dp))
        OutlinedTextField(
            value = name,
            onValueChange = { name = it },
            label = { Text("Full name") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(modifier = Modifier.height(12.dp))
        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Email address") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(modifier = Modifier.height(12.dp))
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Password (6+ characters)") },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth()
        )
        if (!uiState.lastError.isNullOrBlank()) {
            Spacer(modifier = Modifier.height(10.dp))
            Text(uiState.lastError, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
        }
        Spacer(modifier = Modifier.height(18.dp))
        Button(
            onClick = { onRegister(name, email, password) },
            enabled = !uiState.authLoading && name.isNotBlank() && email.isNotBlank() && password.length >= 6,
            modifier = Modifier.fillMaxWidth().height(50.dp),
            shape = RoundedCornerShape(14.dp)
        ) {
            if (uiState.authLoading) CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
            else Text("Register")
        }
        TextButton(onClick = onBackToLogin, modifier = Modifier.fillMaxWidth()) {
            Text("Back to Sign In")
        }
    }
}

// 5. Home Dashboard
@Composable
fun HomeDashboardScreen(
    uiState: NeuroUiState,
    recentConversations: List<ConversationEntity>,
    onQuickPrompt: (String) -> Unit,
    onOpenVoice: () -> Unit,
    onOpenVision: () -> Unit,
    onOpenDocuments: () -> Unit,
    onOpenSearch: () -> Unit,
    onOpenHistory: () -> Unit,
    onOpenProfile: () -> Unit,
    onStartOverlay: () -> Unit,
    onOpenConversation: (String) -> Unit
) {
    var draft by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(18.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("CONAN NEURO", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                    Text(
                        "${uiState.selectedClass} · ${uiState.selectedBoard}",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    IconButton(onClick = onOpenSearch) {
                        Icon(Icons.Outlined.Search, contentDescription = "Search")
                    }
                    Box(
                        modifier = Modifier
                            .size(38.dp)
                            .clip(CircleShape)
                            .background(ElectricBlue.copy(alpha = 0.2f))
                            .clickable(onClick = onOpenProfile),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            (uiState.userName?.firstOrNull() ?: 'N').uppercase(),
                            color = ElectricBlue,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
        }

        // Animated Orb & Central Voice Activation
        item {
            Column(
                modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Box(
                    modifier = Modifier.clickable(onClick = onOpenVoice),
                    contentAlignment = Alignment.Center
                ) {
                    NeuroAiOrb(size = 160.dp, isActive = uiState.isStreaming)
                }
                Spacer(modifier = Modifier.height(10.dp))
                Button(
                    onClick = onOpenVoice,
                    shape = RoundedCornerShape(24.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue)
                ) {
                    Icon(Icons.Outlined.Mic, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Tap to Speak")
                }
            }
        }

        // Quick Text Input
        item {
            OutlinedTextField(
                value = draft,
                onValueChange = { draft = it },
                placeholder = { Text("Ask anything in English, Hindi or Hinglish…") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                trailingIcon = {
                    IconButton(
                        onClick = {
                            if (draft.isNotBlank()) {
                                val text = draft
                                draft = ""
                                onQuickPrompt(text)
                            }
                        }
                    ) {
                        Icon(Icons.Outlined.Send, contentDescription = "Send", tint = ElectricBlue)
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
        }

        // Quick Action Cards
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                QuickActionTile(
                    title = "Screen Vision",
                    subtitle = "Explain visible screen",
                    icon = Icons.Outlined.Visibility,
                    onClick = onOpenVision,
                    modifier = Modifier.weight(1f)
                )
                QuickActionTile(
                    title = "Floating Bubble",
                    subtitle = "Overlay assistant",
                    icon = Icons.Outlined.Layers,
                    onClick = onStartOverlay,
                    modifier = Modifier.weight(1f)
                )
            }
            Spacer(modifier = Modifier.height(12.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                QuickActionTile(
                    title = "PDF Reader",
                    subtitle = "Ask from documents",
                    icon = Icons.Outlined.Description,
                    onClick = onOpenDocuments,
                    modifier = Modifier.weight(1f)
                )
                QuickActionTile(
                    title = "Voice Mode",
                    subtitle = "Continuous EN/HI",
                    icon = Icons.Outlined.Mic,
                    onClick = onOpenVoice,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        // Recent Conversations
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Recent Conversations", style = MaterialTheme.typography.titleMedium)
                TextButton(onClick = onOpenHistory) { Text("View all") }
            }
        }

        if (recentConversations.isEmpty()) {
            item {
                GlassCard(modifier = Modifier.fillMaxWidth()) {
                    Text(
                        "Your conversations stay saved locally on this device and sync only when you enable Cloud Sync.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        } else {
            items(recentConversations, key = { it.id }) { conv ->
                GlassCard(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenConversation(conv.id) }
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(conv.title, style = MaterialTheme.typography.titleMedium, maxLines = 1)
                        if (conv.lastMessagePreview.isNotBlank()) {
                            Text(
                                conv.lastMessagePreview,
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 2
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun QuickActionTile(
    title: String,
    subtitle: String,
    icon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    GlassCard(modifier = modifier.clickable(onClick = onClick)) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(icon, contentDescription = null, tint = ElectricBlue, modifier = Modifier.size(22.dp))
            Text(title, style = MaterialTheme.typography.titleMedium, maxLines = 1)
            Text(
                subtitle,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1
            )
        }
    }
}
