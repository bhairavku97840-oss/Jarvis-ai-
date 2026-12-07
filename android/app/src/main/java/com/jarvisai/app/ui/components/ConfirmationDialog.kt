package com.jarvisai.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.fragment.app.FragmentActivity
import com.jarvisai.app.control.BiometricAuthHelper
import com.jarvisai.app.data.model.PendingConfirmation
import com.jarvisai.app.ui.theme.JarvisCyan
import com.jarvisai.app.ui.theme.JarvisError
import com.jarvisai.app.ui.theme.JarvisNavyElevated
import com.jarvisai.app.ui.theme.JarvisWarning

/**
 * Mandatory confirmation gate before any sensitive phone operation (calls, SMS drafts,
 * file rename/copy/move/delete, or multi-step automation steps).
 * Integrates native Android BiometricPrompt / device credential verification when enabled.
 */
@Composable
fun ActionConfirmationDialog(
    pending: PendingConfirmation,
    isHindi: Boolean,
    biometricEnabled: Boolean,
    activity: FragmentActivity?,
    onConfirmed: () -> Unit,
    onSkipStep: (() -> Unit)?,
    onCancelAll: () -> Unit,
    onAuthFailed: (String) -> Unit
) {
    val needsBio = biometricEnabled && pending.requiresBiometric &&
        (activity != null && BiometricAuthHelper.isDeviceAuthAvailable(activity))

    AlertDialog(
        onDismissRequest = onCancelAll,
        containerColor = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(20.dp),
        icon = {
            Icon(
                imageVector = when {
                    pending.isDestructive -> Icons.Default.Warning
                    needsBio -> Icons.Default.Fingerprint
                    else -> Icons.Default.Security
                },
                contentDescription = null,
                tint = if (pending.isDestructive) JarvisError else JarvisCyan,
                modifier = Modifier.size(28.dp)
            )
        },
        title = {
            Text(
                text = pending.title,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = pending.summary,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = JarvisNavyElevated.copy(alpha = 0.7f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        pending.details.forEach { (label, value) ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Text(
                                    text = value,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Medium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                    }
                }

                if (needsBio) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.Fingerprint,
                            contentDescription = null,
                            tint = JarvisWarning,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = if (isHindi) {
                                "इस संवेदनशील कार्य के लिए बायोमेट्रिक / डिवाइस पिन सत्यापन आवश्यक है।"
                            } else {
                                "Biometric or device PIN verification is required for this sensitive action."
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = JarvisWarning
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (needsBio) {
                        BiometricAuthHelper.authenticate(
                            activity = activity,
                            title = if (isHindi) "JARVIS सुरक्षा सत्यापन" else "JARVIS Security Check",
                            subtitle = pending.title,
                            onSuccess = onConfirmed,
                            onError = onAuthFailed
                        )
                    } else {
                        onConfirmed()
                    }
                },
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (pending.isDestructive) JarvisError else MaterialTheme.colorScheme.primary
                ),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text(
                    text = when {
                        needsBio && isHindi -> "सत्यापित करें"
                        needsBio -> "Verify & Approve"
                        pending.isDestructive && isHindi -> "हाँ, हटाएं"
                        pending.isDestructive -> "Confirm Delete"
                        isHindi -> "अनुमति दें"
                        else -> "Approve"
                    }
                )
            }
        },
        dismissButton = {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (onSkipStep != null) {
                    TextButton(onClick = onSkipStep) {
                        Text(if (isHindi) "छोड़ें" else "Skip")
                    }
                }
                OutlinedButton(
                    onClick = onCancelAll,
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text(if (isHindi) "रद्द करें" else "Cancel", color = Color.White)
                }
            }
        }
    )
}

/**
 * Compact, high-contrast Master Emergency STOP button always accessible in the top bar.
 */
@Composable
fun EmergencyStopButton(
    isHindi: Boolean,
    onStop: () -> Unit,
    modifier: Modifier = Modifier
) {
    Button(
        onClick = onStop,
        modifier = modifier.height(34.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = JarvisError,
            contentColor = Color.White
        ),
        shape = RoundedCornerShape(10.dp),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 12.dp, vertical = 0.dp)
    ) {
        Text(
            text = if (isHindi) "STOP / रोकें" else "STOP",
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.Bold
        )
    }
}
