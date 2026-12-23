package com.conan.neuro.ui.navigation

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.conan.neuro.engine.overlay.NeuroOverlayService
import com.conan.neuro.ui.components.NeuroBottomBar
import com.conan.neuro.ui.components.StatusBanner
import com.conan.neuro.ui.screens.ChatScreen
import com.conan.neuro.ui.screens.DocumentViewerScreen
import com.conan.neuro.ui.screens.HistoryScreen
import com.conan.neuro.ui.screens.HomeDashboardScreen
import com.conan.neuro.ui.screens.LoginScreen
import com.conan.neuro.ui.screens.OnboardingScreen
import com.conan.neuro.ui.screens.PermissionsManagerScreen
import com.conan.neuro.ui.screens.PrivacyDashboardScreen
import com.conan.neuro.ui.screens.ProfileScreen
import com.conan.neuro.ui.screens.RegisterScreen
import com.conan.neuro.ui.screens.SearchScreen
import com.conan.neuro.ui.screens.SettingsScreen
import com.conan.neuro.ui.screens.SplashScreen
import com.conan.neuro.ui.screens.SubscriptionScreen
import com.conan.neuro.ui.screens.VisionScreen
import com.conan.neuro.ui.screens.VoiceScreen
import com.conan.neuro.ui.viewmodel.NeuroViewModel

@Composable
fun NeuroNavGraph(
    viewModel: NeuroViewModel = hiltViewModel(),
    initialRoute: String? = null,
    initialPrompt: String? = null
) {
    val navController = rememberNavController()
    val context = LocalContext.current
    val uiState by viewModel.uiState.collectAsState()
    val recentConvs by viewModel.recentConversations.collectAsState()
    val allConvs by viewModel.allConversations.collectAsState()
    val messages by viewModel.activeMessages.collectAsState()
    val searchResults by viewModel.searchResults.collectAsState()
    val memories by viewModel.memories.collectAsState()
    val shareState by viewModel.screenShareState.collectAsState()
    val isSpeaking by viewModel.ttsEngine.isSpeaking.collectAsState()

    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route ?: "splash"

    val showBottomBar = currentRoute in setOf("home", "chat", "voice", "vision", "profile")

    val startOverlayAction = {
        if (Settings.canDrawOverlays(context)) {
            ContextCompat.startForegroundService(context, Intent(context, NeuroOverlayService::class.java))
        } else {
            context.startActivity(
                Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
            )
        }
    }

    Scaffold(
        bottomBar = {
            if (showBottomBar) {
                NeuroBottomBar(
                    currentRoute = currentRoute,
                    onNavigate = { route ->
                        navController.navigate(route) {
                            popUpTo("home") { saveState = true }
                            launchSingleTop = true
                            restoreState = true
                        }
                    }
                )
            }
        }
    ) { innerPadding ->
        Column(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
            if (currentRoute !in setOf("splash", "onboarding", "login", "register")) {
                StatusBanner(
                    error = uiState.lastError,
                    info = uiState.infoMessage,
                    onDismiss = { viewModel.clearBanner() }
                )
            }

            Box(modifier = Modifier.weight(1f)) {
                NavHost(navController = navController, startDestination = "splash") {
                    composable("splash") {
                        SplashScreen {
                            val next = when {
                                !viewModel.hasCompletedOnboarding() -> "onboarding"
                                !initialRoute.isNullOrBlank() -> initialRoute
                                else -> "home"
                            }
                            if (!initialPrompt.isNullOrBlank()) {
                                viewModel.sendChatMessage(initialPrompt)
                            }
                            navController.navigate(next) { popUpTo("splash") { inclusive = true } }
                        }
                    }
                    composable("onboarding") {
                        OnboardingScreen(
                            onComplete = { age, sync ->
                                viewModel.completeOnboarding(age, sync)
                                navController.navigate("home") { popUpTo("onboarding") { inclusive = true } }
                            },
                            onGoLogin = { navController.navigate("login") }
                        )
                    }
                    composable("login") {
                        LoginScreen(
                            uiState = uiState,
                            onSignIn = { e, p ->
                                viewModel.signIn(e, p) {
                                    navController.navigate("home") { popUpTo("login") { inclusive = true } }
                                }
                            },
                            onGoRegister = { navController.navigate("register") },
                            onContinueGuest = { navController.navigate("home") { popUpTo("login") { inclusive = true } } }
                        )
                    }
                    composable("register") {
                        RegisterScreen(
                            uiState = uiState,
                            onRegister = { n, e, p ->
                                viewModel.register(n, e, p) {
                                    navController.navigate("home") { popUpTo("register") { inclusive = true } }
                                }
                            },
                            onBackToLogin = { navController.popBackStack() }
                        )
                    }
                    composable("home") {
                        HomeDashboardScreen(
                            uiState = uiState,
                            recentConversations = recentConvs,
                            onQuickPrompt = { prompt ->
                                viewModel.sendChatMessage(prompt)
                                navController.navigate("chat")
                            },
                            onOpenVoice = { navController.navigate("voice") },
                            onOpenVision = { navController.navigate("vision") },
                            onOpenDocuments = { navController.navigate("documents") },
                            onOpenSearch = { navController.navigate("search") },
                            onOpenHistory = { navController.navigate("history") },
                            onOpenProfile = { navController.navigate("profile") },
                            onStartOverlay = startOverlayAction,
                            onOpenConversation = { id ->
                                viewModel.openConversation(id)
                                navController.navigate("chat")
                            }
                        )
                    }
                    composable("chat") {
                        ChatScreen(
                            uiState = uiState,
                            messages = messages,
                            onSend = { text, att -> viewModel.sendChatMessage(text, att) },
                            onStop = { viewModel.stopGeneration() },
                            onRegenerate = { viewModel.regenerateLastReply() },
                            onNewChat = { viewModel.openConversation(null) },
                            onOpenDocuments = { navController.navigate("documents") }
                        )
                    }
                    composable("voice") {
                        VoiceScreen(
                            uiState = uiState,
                            speechEngine = viewModel.speechEngine,
                            isSpeaking = isSpeaking,
                            onTranscriptReady = { viewModel.handleVoiceResult(it) },
                            onLanguageChange = { viewModel.setLanguage(it) },
                            onToggleContinuous = { viewModel.toggleContinuousVoice(it) },
                            onStopSpeaking = { viewModel.stopSpeaking() }
                        )
                    }
                    composable("vision") {
                        VisionScreen(
                            uiState = uiState,
                            shareState = shareState,
                            onAnalyzeScreen = { ctx, q -> viewModel.analyzeScreenFrame(ctx, q) }
                        )
                    }
                    composable("documents") {
                        DocumentViewerScreen(
                            uiState = uiState,
                            onAnalyzePage = { q, b64, name, page, total ->
                                viewModel.runVisionCall(q, b64, name, pageNumber = page, totalPages = total)
                            }
                        )
                    }
                    composable("history") {
                        HistoryScreen(
                            conversations = allConvs,
                            onOpenConversation = { id ->
                                viewModel.openConversation(id)
                                navController.navigate("chat")
                            },
                            onRename = { id, title -> viewModel.renameConversation(id, title) },
                            onDelete = { id -> viewModel.deleteConversation(id) }
                        )
                    }
                    composable("search") {
                        SearchScreen(
                            query = uiState.searchQuery,
                            results = searchResults,
                            onQueryChange = { viewModel.updateSearchQuery(it) },
                            onOpenConversation = { id ->
                                viewModel.openConversation(id)
                                navController.navigate("chat")
                            }
                        )
                    }
                    composable("profile") {
                        ProfileScreen(
                            uiState = uiState,
                            onNavigate = { route -> navController.navigate(route) },
                            onSignOut = { viewModel.signOut() }
                        )
                    }
                    composable("settings") {
                        SettingsScreen(
                            uiState = uiState,
                            onThemeChange = { viewModel.setThemeMode(it) },
                            onClassBoardChange = { c, b -> viewModel.setClassAndBoard(c, b) },
                            onTtsRateChange = { viewModel.setTtsRate(it) },
                            onCheckHealth = { viewModel.refreshBackendStatus() }
                        )
                    }
                    composable("privacy") {
                        PrivacyDashboardScreen(
                            uiState = uiState,
                            memories = memories,
                            onToggleCloudSync = { viewModel.setConsentCloudSync(it) },
                            onToggleVoiceRefine = { viewModel.setConsentVoiceRefinement(it) },
                            onAddMemory = { l, v -> viewModel.addMemory(l, v) },
                            onDeleteMemory = { viewModel.deleteMemory(it) },
                            onSubmitParentalConsent = { viewModel.submitParentalConsent(it) },
                            onExportData = { viewModel.exportData() },
                            onWipeAllData = {
                                viewModel.wipeAllDataAndReset()
                                navController.navigate("onboarding") { popUpTo(0) }
                            }
                        )
                    }
                    composable("permissions") { PermissionsManagerScreen() }
                    composable("subscription") {
                        SubscriptionScreen(uiState = uiState, onRefresh = { viewModel.refreshBackendStatus() })
                    }
                }
            }
        }
    }

    // Confirmation gate for sensitive voice commands
    uiState.pendingCommand?.let { pending ->
        AlertDialog(
            onDismissRequest = { viewModel.dismissPendingCommand() },
            title = { Text(pending.label) },
            text = { Text(pending.description) },
            confirmButton = {
                TextButton(onClick = { viewModel.confirmPendingCommand() }) { Text("Confirm") }
            },
            dismissButton = {
                TextButton(onClick = { viewModel.dismissPendingCommand() }) { Text("Cancel") }
            }
        )
    }
}
