package com.jarvisai.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.PhoneAndroid
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Screenshot
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Wifi
import androidx.compose.material.icons.filled.WifiOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.jarvisai.app.data.model.SupportedLanguages
import com.jarvisai.app.ui.components.JarvisOrb
import com.jarvisai.app.ui.theme.JarvisBlue
import com.jarvisai.app.ui.theme.JarvisCyan
import com.jarvisai.app.ui.theme.JarvisSuccess
import com.jarvisai.app.ui.theme.JarvisWarning
import com.jarvisai.app.viewmodel.JarvisUiState

@Composable
fun DashboardScreen(
    uiState: JarvisUiState,
    onOpenVoice: () -> Unit,
    onOpenChat: () -> Unit,
    onOpenControl: () -> Unit,
    onOpenFiles: () -> Unit,
    onOpenScreenAssistant: () -> Unit,
    onOpenConversation: (String) -> Unit,
    onOpenSettings: () -> Unit,
    onRefreshStatus: () -> Unit
) {
    val isHi = uiState.isHindi
    val lang = SupportedLanguages.byCode(uiState.preferences.languageCode)
    val connected = uiState.serverStatus?.geminiConfigured == true

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 16.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        // Header row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(
                    text = "JARVIS AI",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Icon(
                        imageVector = if (connected) Icons.Default.Wifi else Icons.Default.WifiOff,
                        contentDescription = null,
                        tint = if (connected) JarvisSuccess else JarvisWarning,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        text = when {
                            uiState.serverStatus == null && uiState.statusError == null ->
                                if (isHi) "बैकएंड जाँच..." else "Checking backend..."
                            connected ->
                                if (isHi) "AI कनेक्टेड · ${lang.nativeName}" else "AI Connected · ${lang.nativeName}"
                            else ->
                                if (isHi) "बैकएंड ऑफ़लाइन" else "Backend unreachable"
                        },
                        style = MaterialTheme.typography.labelMedium,
                        color = if (connected) JarvisSuccess else JarvisWarning
                    )
                }
            }

            Row {
                IconButton(onClick = onRefreshStatus) {
                    Icon(Icons.Default.Refresh, contentDescription = "Refresh status")
                }
                IconButton(onClick = onOpenSettings) {
                    Icon(Icons.Default.Settings, contentDescription = "Settings")
                }
            }
        }

        Spacer(Modifier.height(22.dp))

        // Dominant focal anchor: animated circular orb
        JarvisOrb(
            size = 188.dp,
            isOffline = uiState.statusError != null
        )

        Spacer(Modifier.height(18.dp))

        Text(
            text = "${uiState.preferences.displayName} · ${if (isHi) "लोकल गेस्ट" else "Local Guest"}",
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(Modifier.height(6.dp))
        Text(
            text = lang.welcomeGreeting,
            style = MaterialTheme.typography.headlineMedium,
            textAlign = TextAlign.Center,
            color = MaterialTheme.colorScheme.onBackground
        )

        Spacer(Modifier.height(24.dp))

        // Large primary Microphone and Chat buttons
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Button(
                onClick = onOpenVoice,
                modifier = Modifier
                    .weight(1f)
                    .height(58.dp),
                shape = RoundedCornerShape(16.dp),
                colors = ButtonDefaults.buttonColors(containerColor = JarvisBlue)
            ) {
                Icon(Icons.Default.Mic, contentDescription = null, tint = Color.White)
                Spacer(Modifier.size(8.dp))
                Text(
                    text = if (isHi) "लाइव वॉइस" else "Live Voice",
                    color = Color.White,
                    maxLines = 1
                )
            }

            OutlinedButton(
                onClick = onOpenChat,
                modifier = Modifier
                    .weight(1f)
                    .height(58.dp),
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
            ) {
                Icon(Icons.Default.ChatBubbleOutline, contentDescription = null, tint = JarvisCyan)
                Spacer(Modifier.size(8.dp))
                Text(
                    text = if (isHi) "टेक्स्ट चैट" else "Text Chat",
                    maxLines = 1
                )
            }
        }

        Spacer(Modifier.height(28.dp))

        // Quick action grid (2x2)
        Text(
            text = if (isHi) "त्वरित कार्य" else "Quick actions",
            style = MaterialTheme.typography.titleMedium,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(12.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            QuickActionCard(
                modifier = Modifier.weight(1f),
                icon = Icons.Default.PhoneAndroid,
                title = if (isHi) "फ़ोन कंट्रोल" else "Phone Control",
                status = if (isHi) "सक्रिय" else "Ready",
                active = true,
                onClick = onOpenControl
            )
            QuickActionCard(
                modifier = Modifier.weight(1f),
                icon = Icons.Default.Mic,
                title = if (isHi) "वॉइस असिस्टेंट" else "Live Voice",
                status = if (isHi) "सक्रिय" else "Ready",
                active = true,
                onClick = onOpenVoice
            )
        }
        Spacer(Modifier.height(12.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            QuickActionCard(
                modifier = Modifier.weight(1f),
                icon = Icons.Default.FolderOpen,
                title = if (isHi) "मेरी फ़ाइलें (SAF)" else "My Files (SAF)",
                status = if (isHi) "सक्रिय" else "Ready",
                active = true,
                onClick = onOpenFiles
            )
            QuickActionCard(
                modifier = Modifier.weight(1f),
                icon = Icons.Default.Screenshot,
                title = if (isHi) "स्क्रीन AI" else "Screen AI",
                status = if (isHi) "सहमति" else "Consent",
                active = true,
                onClick = onOpenScreenAssistant
            )
        }

        // Recent conversations preview
        if (uiState.conversations.isNotEmpty()) {
            Spacer(Modifier.height(28.dp))
            Text(
                text = if (isHi) "हाल की बातचीत" else "Recent conversations",
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))

            uiState.conversations.take(3).forEach { convo ->
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 8.dp)
                        .clickable { onOpenConversation(convo.id) },
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = convo.title,
                            style = MaterialTheme.typography.bodyMedium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        Text(
                            text = "${convo.messages.size}",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun QuickActionCard(
    modifier: Modifier,
    icon: ImageVector,
    title: String,
    status: String,
    active: Boolean,
    onClick: () -> Unit
) {
    Surface(
        modifier = modifier
            .height(104.dp)
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(14.dp),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = if (active) JarvisCyan else MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(20.dp)
                )
                Text(
                    text = status,
                    style = MaterialTheme.typography.labelMedium,
                    color = if (active) JarvisCyan else MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1
                )
            }
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}
