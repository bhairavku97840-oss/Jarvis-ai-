package com.jarvisai.app.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.jarvisai.app.ui.theme.JarvisBlack
import com.jarvisai.app.ui.theme.JarvisBlue
import com.jarvisai.app.ui.theme.JarvisCyan

@Composable
fun JarvisOrb(
    modifier: Modifier = Modifier,
    size: Dp = 180.dp,
    isActive: Boolean = false,
    isOffline: Boolean = false,
    audioLevel: Float = 0f
) {
    val transition = rememberInfiniteTransition(label = "jarvisOrb")
    val outerAngle by transition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = if (isActive) 5500 else 18000, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "outerAngle"
    )
    val innerAngle by transition.animateFloat(
        initialValue = 360f,
        targetValue = 0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = if (isActive) 4200 else 14000, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "innerAngle"
    )
    val breathe by transition.animateFloat(
        initialValue = 0.94f,
        targetValue = 1.04f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = if (isActive) 1100 else 3200),
            repeatMode = RepeatMode.Reverse
        ),
        label = "breathe"
    )

    val smoothLevel by animateFloatAsState(
        targetValue = audioLevel.coerceIn(0f, 1f),
        animationSpec = tween(durationMillis = 90),
        label = "smoothAudioLevel"
    )

    val primaryColor = if (isOffline) Color(0xFF64748B) else JarvisBlue
    val accentColor = if (isOffline) Color(0xFF94A3B8) else JarvisCyan

    Canvas(modifier = modifier.size(size)) {
        val center = Offset(this.size.width / 2f, this.size.height / 2f)
        val baseRadius = (minOf(this.size.width, this.size.height) / 2f) * (0.86f + smoothLevel * 0.1f)

        // Ambient radial glow
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(
                    accentColor.copy(alpha = if (isActive) 0.34f else 0.18f),
                    primaryColor.copy(alpha = 0.08f),
                    Color.Transparent
                ),
                center = center,
                radius = baseRadius * 1.25f * breathe
            ),
            radius = baseRadius * 1.25f * breathe,
            center = center
        )

        // Subtle outer perimeter hairline
        drawCircle(
            color = primaryColor.copy(alpha = 0.25f),
            radius = baseRadius,
            center = center,
            style = Stroke(width = 1.5.dp.toPx())
        )

        // Rotating outer optical arcs
        rotate(degrees = outerAngle, pivot = center) {
            val arcRadius = baseRadius * 0.87f
            val topLeft = Offset(center.x - arcRadius, center.y - arcRadius)
            val arcSize = Size(arcRadius * 2f, arcRadius * 2f)
            val stroke = Stroke(width = 3.5.dp.toPx(), cap = StrokeCap.Round)
            drawArc(
                color = primaryColor,
                startAngle = 0f,
                sweepAngle = 115f,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = stroke
            )
            drawArc(
                color = accentColor.copy(alpha = 0.85f),
                startAngle = 148f,
                sweepAngle = 82f,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = stroke
            )
            drawArc(
                color = primaryColor.copy(alpha = 0.55f),
                startAngle = 262f,
                sweepAngle = 68f,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = stroke
            )
        }

        // Counter-rotating inner aperture arcs
        rotate(degrees = innerAngle, pivot = center) {
            val innerRadius = baseRadius * 0.66f
            val topLeft = Offset(center.x - innerRadius, center.y - innerRadius)
            val arcSize = Size(innerRadius * 2f, innerRadius * 2f)
            val stroke = Stroke(width = 2.8.dp.toPx(), cap = StrokeCap.Round)
            drawArc(
                color = accentColor,
                startAngle = 25f,
                sweepAngle = 128f,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = stroke
            )
            drawArc(
                color = Color(0xFF7DD3FC).copy(alpha = if (isOffline) 0.4f else 0.9f),
                startAngle = 205f,
                sweepAngle = 110f,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = stroke
            )
        }

        // Inner dark lens cradle
        drawCircle(
            color = JarvisBlack.copy(alpha = 0.72f),
            radius = baseRadius * 0.44f,
            center = center
        )
        drawCircle(
            color = accentColor.copy(alpha = 0.45f),
            radius = baseRadius * 0.44f,
            center = center,
            style = Stroke(width = 1.4.dp.toPx())
        )

        // Luminous reactive center core
        val coreRadius = baseRadius * (0.17f + smoothLevel * 0.08f) * breathe
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(Color(0xFFE0F7FF), accentColor, primaryColor.copy(alpha = 0f)),
                center = center,
                radius = coreRadius * 2.1f
            ),
            radius = coreRadius * 2.1f,
            center = center
        )
        drawCircle(
            color = if (isOffline) Color(0xFFCBD5E1) else Color(0xFFE0F7FF),
            radius = coreRadius * 0.72f,
            center = center
        )
    }
}
