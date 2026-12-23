package com.conan.neuro.core.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable

private val NeuroDarkColors = darkColorScheme(
    primary = ElectricBlue,
    onPrimary = MidnightBlack,
    primaryContainer = DeepNavy,
    onPrimaryContainer = SoftWhite,
    secondary = NeuroViolet,
    onSecondary = SoftWhite,
    secondaryContainer = NavyElevated,
    onSecondaryContainer = SoftWhite,
    background = MidnightBlack,
    onBackground = SoftWhite,
    surface = DeepNavy,
    onSurface = SoftWhite,
    surfaceVariant = NavyElevated,
    onSurfaceVariant = CoolGrey,
    outline = HairlineDark,
    error = StatusDanger,
    onError = SoftWhite
)

private val NeuroLightColors = lightColorScheme(
    primary = ElectricBlue,
    onPrimary = LightSurface,
    primaryContainer = LightSurfaceAlt,
    onPrimaryContainer = LightInk,
    secondary = NeuroViolet,
    onSecondary = LightSurface,
    secondaryContainer = LightSurfaceAlt,
    onSecondaryContainer = LightInk,
    background = LightCanvas,
    onBackground = LightInk,
    surface = LightSurface,
    onSurface = LightInk,
    surfaceVariant = LightSurfaceAlt,
    onSurfaceVariant = LightMuted,
    outline = LightHairline,
    error = StatusDanger,
    onError = LightSurface
)

enum class ThemeMode {
    DARK, LIGHT, SYSTEM
}

@Composable
fun ConanNeuroTheme(
    themeMode: ThemeMode = ThemeMode.DARK,
    content: @Composable () -> Unit
) {
    val useDark = when (themeMode) {
        ThemeMode.DARK -> true
        ThemeMode.LIGHT -> false
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
    }

    MaterialTheme(
        colorScheme = if (useDark) NeuroDarkColors else NeuroLightColors,
        typography = NeuroTypography,
        content = content
    )
}
