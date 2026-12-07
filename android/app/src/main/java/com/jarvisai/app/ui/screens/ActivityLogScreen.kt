package com.jarvisai.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.DeleteSweep
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.jarvisai.app.data.model.ActivityLogStatus
import com.jarvisai.app.ui.theme.JarvisCyan
import com.jarvisai.app.ui.theme.JarvisError
import com.jarvisai.app.ui.theme.JarvisSuccess
import com.jarvisai.app.ui.theme.JarvisWarning
import com.jarvisai.app.viewmodel.JarvisUiState
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun ActivityLogScreen(
    uiState: JarvisUiState,
    onBack: () -> Unit,
    onClearLogs: () -> Unit
) {
    val isHi = uiState.isHindi
    var showClearConfirm by remember { mutableStateOf(false) }
    val formatter = remember { SimpleDateFormat("dd MMM, HH:mm:ss", Locale.getDefault()) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack) {
                    Icon(Icons.Default.ArrowBack, contentDescription = "Back")
                }
                Column {
                    Text(
                        text = if (isHi) "गतिविधि इतिहास (Activity Log)" else "Activity History",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        text = if (isHi) {
                            "केवल इस डिवाइस पर सहेजा गया (${uiState.activityLogs.size})"
                        } else {
                            "Stored locally on device (${uiState.activityLogs.size} entries)"
                        },
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            if (uiState.activityLogs.isNotEmpty()) {
                IconButton(onClick = { showClearConfirm = true }) {
                    Icon(Icons.Default.DeleteSweep, contentDescription = "Clear logs", tint = JarvisError)
                }
            }
        }

        if (uiState.activityLogs.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text(
                    text = if (isHi) "अभी तक कोई गतिविधि दर्ज नहीं हुई है।" else "No phone control actions recorded yet.",
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        } else {
            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxSize()
            ) {
                items(uiState.activityLogs, key = { it.id }) { entry ->
                    val statusColor = when (entry.status) {
                        ActivityLogStatus.EXECUTED -> JarvisSuccess
                        ActivityLogStatus.AWAITING_CONFIRMATION -> JarvisCyan
                        ActivityLogStatus.CANCELLED, ActivityLogStatus.BLOCKED -> JarvisWarning
                        ActivityLogStatus.STOPPED, ActivityLogStatus.ERROR -> JarvisError
                    }
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = "${entry.category} · ${entry.status.name}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = statusColor,
                                    fontWeight = FontWeight.SemiBold
                                )
                                Text(
                                    text = formatter.format(Date(entry.timestampMs)),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Text(entry.title, fontWeight = FontWeight.Medium)
                            if (entry.detail.isNotBlank()) {
                                Text(
                                    text = entry.detail,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
                item { Spacer(Modifier.height(16.dp)) }
            }
        }
    }

    if (showClearConfirm) {
        AlertDialog(
            onDismissRequest = { showClearConfirm = false },
            title = { Text(if (isHi) "गतिविधि लॉग साफ़ करें?" else "Clear activity history?") },
            text = {
                Text(
                    if (isHi) {
                        "इस डिवाइस में दर्ज सभी कमांड और एक्शन लॉग हटा दिए जाएंगे।"
                    } else {
                        "All recorded command and action entries on this device will be permanently removed."
                    }
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        onClearLogs()
                        showClearConfirm = false
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = JarvisError)
                ) {
                    Text(if (isHi) "हाँ, साफ़ करें" else "Clear All")
                }
            },
            dismissButton = {
                TextButton(onClick = { showClearConfirm = false }) {
                    Text(if (isHi) "रद्द करें" else "Cancel")
                }
            }
        )
    }
}
