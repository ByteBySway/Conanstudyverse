package com.conan.neuro

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.hilt.navigation.compose.hiltViewModel
import com.conan.neuro.core.theme.ConanNeuroTheme
import com.conan.neuro.engine.overlay.NeuroOverlayService
import com.conan.neuro.ui.navigation.NeuroNavGraph
import com.conan.neuro.ui.viewmodel.NeuroViewModel
import dagger.hilt.android.AndroidEntryPoint

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        val startRoute = intent?.getStringExtra(NeuroOverlayService.EXTRA_START_ROUTE)
        val quickPrompt = intent?.getStringExtra(NeuroOverlayService.EXTRA_QUICK_PROMPT)

        setContent {
            val viewModel: NeuroViewModel = hiltViewModel()
            val uiState by viewModel.uiState.collectAsState()
            ConanNeuroTheme(themeMode = uiState.themeMode) {
                NeuroNavGraph(
                    viewModel = viewModel,
                    initialRoute = startRoute,
                    initialPrompt = quickPrompt
                )
            }
        }
    }
}
