package com.conan.neuro.ui.components

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.PersonOutline
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.conan.neuro.core.theme.ElectricBlue
import com.conan.neuro.core.theme.NeuroViolet

/**
 * Custom animated AI orb rendered natively via Jetpack Compose Canvas.
 * Pulses softly when idle and expands dynamically during active listening/streaming.
 */
@Composable
fun NeuroAiOrb(
    modifier: Modifier = Modifier,
    size: Dp = 148.dp,
    isActive: Boolean = false,
    amplitude: Float = 0f
) {
    val transition = rememberInfiniteTransition(label = "neuro_orb")
    val breath by transition.animateFloat(
        initialValue = 0.92f,
        targetValue = if (isActive) 1.08f else 1.0f,
        animationSpec = infiniteRepeatable(
            animation = tween(if (isActive) 900 else 2800, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "orb_breath"
    )
    val rotation by transition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(if (isActive) 3200 else 9000, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "orb_orbit"
    )

    val dynamicBoost = (amplitude / 12f).coerceIn(0f, 0.25f)

    Canvas(modifier = modifier.size(size)) {
        val center = Offset(this.size.width / 2f, this.size.height / 2f)
        val baseRadius = this.size.minDimension * 0.34f * (breath + dynamicBoost)

        // Outer ambient halo
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(
                    ElectricBlue.copy(alpha = if (isActive) 0.38f else 0.18f),
                    NeuroViolet.copy(alpha = if (isActive) 0.22f else 0.08f),
                    Color.Transparent
                ),
                center = center,
                radius = baseRadius * 1.9f
            ),
            radius = baseRadius * 1.9f,
            center = center
        )

        // Core sphere gradient
        drawCircle(
            brush = Brush.linearGradient(
                colors = listOf(ElectricBlue, NeuroViolet),
                start = Offset(center.x - baseRadius, center.y - baseRadius),
                end = Offset(center.x + baseRadius, center.y + baseRadius)
            ),
            radius = baseRadius * 0.85f,
            center = center
        )

        // Precision orbital hairline rings
        drawCircle(
            color = Color.White.copy(alpha = 0.28f),
            radius = baseRadius * 1.18f,
            center = center,
            style = Stroke(width = 1.5f)
        )

        val rad = Math.toRadians(rotation.toDouble())
        val node = Offset(
            x = center.x + (kotlin.math.cos(rad) * baseRadius * 1.18f).toFloat(),
            y = center.y + (kotlin.math.sin(rad) * baseRadius * 1.18f).toFloat()
        )
        drawCircle(
            color = Color.White.copy(alpha = 0.9f),
            radius = 4.5f,
            center = node
        )
    }
}

@Composable
fun GlassCard(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    val shape = RoundedCornerShape(18.dp)
    Box(
        modifier = modifier
            .clip(shape)
            .background(MaterialTheme.colorScheme.surface.copy(alpha = 0.88f))
            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.85f), shape)
            .padding(16.dp)
    ) {
        content()
    }
}

/**
 * Lightweight native Markdown + fenced code block renderer (no WebView needed).
 */
@Composable
fun NeuroFormattedText(
    text: String,
    modifier: Modifier = Modifier,
    textColor: Color = MaterialTheme.colorScheme.onSurface
) {
    val segments = text.split("```")
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        segments.forEachIndexed { index, segment ->
            val trimmed = segment.trim()
            if (trimmed.isEmpty()) return@forEachIndexed
            if (index % 2 == 1) {
                val lines = trimmed.lines()
                val lang = if (lines.firstOrNull()?.matches(Regex("[a-zA-Z0-9_+#.-]{1,18}")) == true) {
                    lines.first()
                } else ""
                val code = if (lang.isNotEmpty()) lines.drop(1).joinToString("\n") else trimmed
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0xFF040914))
                        .border(1.dp, ElectricBlue.copy(alpha = 0.25f), RoundedCornerShape(12.dp))
                        .padding(12.dp)
                ) {
                    if (lang.isNotEmpty()) {
                        Text(
                            text = lang.uppercase(),
                            color = ElectricBlue,
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                    }
                    Text(
                        text = code,
                        color = Color(0xFFE2EBFF),
                        fontSize = 12.5.sp,
                        lineHeight = 18.sp,
                        fontFamily = FontFamily.Monospace
                    )
                }
            } else {
                Text(
                    text = trimmed.replace("**", ""),
                    style = MaterialTheme.typography.bodyLarge,
                    color = textColor
                )
            }
        }
    }
}

enum class BottomNavTab(val route: String, val label: String) {
    HOME("home", "Home"),
    CHAT("chat", "Chat"),
    VOICE("voice", "Voice"),
    VISION("vision", "Vision"),
    PROFILE("profile", "Profile")
}

@Composable
fun NeuroBottomBar(
    currentRoute: String,
    onNavigate: (String) -> Unit
) {
    NavigationBar(
        containerColor = MaterialTheme.colorScheme.background,
        tonalElevation = 0.dp,
        modifier = Modifier.border(
            width = 0.5.dp,
            color = MaterialTheme.colorScheme.outline.copy(alpha = 0.6f)
        )
    ) {
        BottomNavTab.entries.forEach { tab ->
            val selected = currentRoute == tab.route
            val icon = when (tab) {
                BottomNavTab.HOME -> Icons.Outlined.Home
                BottomNavTab.CHAT -> Icons.Outlined.ChatBubbleOutline
                BottomNavTab.VOICE -> Icons.Outlined.Mic
                BottomNavTab.VISION -> Icons.Outlined.Visibility
                BottomNavTab.PROFILE -> Icons.Outlined.PersonOutline
            }
            NavigationBarItem(
                selected = selected,
                onClick = { onNavigate(tab.route) },
                icon = { Icon(icon, contentDescription = tab.label) },
                label = { Text(tab.label, maxLines = 1) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = ElectricBlue,
                    selectedTextColor = ElectricBlue,
                    unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                    unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant,
                    indicatorColor = ElectricBlue.copy(alpha = 0.14f)
                )
            )
        }
    }
}

@Composable
fun StatusBanner(
    error: String?,
    info: String?,
    onDismiss: () -> Unit
) {
    val msg = error ?: info ?: return
    val isError = error != null
    val tint = if (isError) MaterialTheme.colorScheme.error else ElectricBlue
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 6.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(tint.copy(alpha = 0.12f))
            .border(1.dp, tint.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(
            text = msg,
            color = MaterialTheme.colorScheme.onSurface,
            style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.weight(1f)
        )
        androidx.compose.material3.TextButton(onClick = onDismiss) {
            Text("OK", color = tint)
        }
    }
}
