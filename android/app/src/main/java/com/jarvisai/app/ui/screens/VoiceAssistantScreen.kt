package com.jarvisai.app.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CallEnd
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.PanTool
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.VolumeOff
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.jarvisai.app.data.model.MessageRole
import com.jarvisai.app.data.model.SupportedLanguages
import com.jarvisai.app.data.model.SupportedVoices
import com.jarvisai.app.data.model.VoiceConnectionState
import com.jarvisai.app.ui.components.JarvisOrb
import com.jarvisai.app.ui.theme.JarvisBlue
import com.jarvisai.app.ui.theme.JarvisCyan
import com.jarvisai.app.ui.theme.JarvisError
import com.jarvisai.app.ui.theme.JarvisWarning
import com.jarvisai.app.viewmodel.JarvisUiState

@Composable
fun VoiceAssistantScreen(
    uiState: JarvisUiState,
    onStartVoice: () -> Unit,
    onStopVoice: () -> Unit,
    onToggleMute: () -> Unit,
    onToggleSpeaker: () -> Unit,
    onInterrupt: () -> Unit,
    onVoicePresetChanged: (String) -> Unit
) {
    val context = LocalContext.current
    val isHi = uiState.isHindi
    val lang = SupportedLanguages.byCode(uiState.preferences.languageCode)

    var showPermissionRationale by remember { mutableStateOf(false) }
    var permissionDeniedNote by remember { mutableStateOf(false) }
    var voiceMenuOpen by remember { mutableStateOf(false) }
    val transcriptState = rememberLazyListState()

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            permissionDeniedNote = false
            onStartVoice()
        } else {
            permissionDeniedNote = true
        }
    }

    val requestAndStart = {
        val hasPerm = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (hasPerm) {
            onStartVoice()
        } else {
            showPermissionRationale = true
        }
    }

    // Auto-scroll live transcript
    LaunchedEffect(uiState.liveTranscript.size, uiState.liveUserDraft, uiState.liveAiDraft) {
        val count = uiState.liveTranscript.size
        if (count > 0) transcriptState.animateScrollToItem(count - 1)
    }

    // Ensure session cleanly closes if screen leaves composition
    DisposableEffect(Unit) {
        onDispose {
            onStopVoice()
        }
    }

    val isActive = uiState.voiceState in setOf(
        VoiceConnectionState.CONNECTING,
        VoiceConnectionState.LISTENING,
        VoiceConnectionState.SPEAKING
    )

    val statusText = when (uiState.voiceState) {
        VoiceConnectionState.CONNECTING ->
            if (isHi) "Gemini Live से जुड़ रहा है..." else "Connecting to Gemini Live..."
        VoiceConnectionState.SPEAKING ->
            if (isHi) "JARVIS बोल रहा है · बोलकर या बटन दबाकर रोकें" else "JARVIS speaking · Interrupt anytime"
        VoiceConnectionState.LISTENING ->
            if (uiState.isMicMuted) {
                if (isHi) "माइक्रोफ़ोन म्यूट है" else "Microphone muted"
            } else {
                if (isHi) "सुन रहा है · हिन्दी या किसी भी भाषा में बोलें" else "Listening · Speak naturally"
            }
        VoiceConnectionState.ERROR ->
            if (isHi) "कनेक्शन रुका हुआ है" else "Connection interrupted"
        VoiceConnectionState.IDLE ->
            if (isHi) "बात शुरू करने के लिए माइक बटन टैप करें" else "Tap the microphone button to start"
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 20.dp, vertical = 14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        // Top metadata & voice preset selector
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text("Gemini Live", style = MaterialTheme.typography.titleMedium)
                Text(
                    text = "${lang.nativeName} · 16kHz / 24kHz PCM",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Column {
                OutlinedButton(
                    onClick = { if (!isActive) voiceMenuOpen = true },
                    enabled = !isActive,
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text(uiState.preferences.voiceName, style = MaterialTheme.typography.labelMedium)
                }
                DropdownMenu(
                    expanded = voiceMenuOpen,
                    onDismissRequest = { voiceMenuOpen = false }
                ) {
                    SupportedVoices.all.forEach { preset ->
                        DropdownMenuItem(
                            text = { Text("${preset.id} · ${preset.description}") },
                            onClick = {
                                onVoicePresetChanged(preset.id)
                                voiceMenuOpen = false
                            }
                        )
                    }
                }
            }
        }

        // Animated reactive orb + status
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.padding(vertical = 8.dp)
        ) {
            JarvisOrb(
                size = 200.dp,
                isActive = uiState.voiceState == VoiceConnectionState.SPEAKING ||
                    uiState.voiceState == VoiceConnectionState.CONNECTING,
                isOffline = uiState.voiceState == VoiceConnectionState.ERROR,
                audioLevel = if (uiState.voiceState == VoiceConnectionState.LISTENING && !uiState.isMicMuted) {
                    uiState.micLevel
                } else 0f
            )
            Spacer(Modifier.height(14.dp))
            Text(
                text = if (isHi) "JARVIS लाइव वॉइस" else "JARVIS Live Voice",
                style = MaterialTheme.typography.headlineMedium
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = statusText,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )

            if (permissionDeniedNote) {
                Spacer(Modifier.height(10.dp))
                Text(
                    text = if (isHi) {
                        "माइक्रोफ़ोन अनुमति अस्वीकृत है। कृपया Android ऐप सेटिंग्स में अनुमति दें।"
                    } else {
                        "Microphone permission denied. Please enable RECORD_AUDIO in Android App Settings."
                    },
                    color = JarvisWarning,
                    style = MaterialTheme.typography.labelMedium,
                    textAlign = TextAlign.Center
                )
            }

            uiState.voiceError?.let { err ->
                Spacer(Modifier.height(10.dp))
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = JarvisError.copy(alpha = 0.12f),
                    border = BorderStroke(1.dp, JarvisError.copy(alpha = 0.4f))
                ) {
                    Text(
                        text = err,
                        color = JarvisError,
                        style = MaterialTheme.typography.bodyMedium,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                        textAlign = TextAlign.Center
                    )
                }
            }
        }

        // Live transcription panel
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .height(148.dp),
            shape = RoundedCornerShape(16.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
        ) {
            if (uiState.liveTranscript.isEmpty() && uiState.liveUserDraft.isBlank() && uiState.liveAiDraft.isBlank()) {
                Column(
                    modifier = Modifier.fillMaxSize().padding(16.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = if (isHi) "लाइव ट्रांसक्रिप्ट यहाँ दिखेगा।" else "Live transcript will appear here.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            } else {
                LazyColumn(
                    state = transcriptState,
                    modifier = Modifier.fillMaxSize().padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(uiState.liveTranscript, key = { it.id }) { line ->
                        val isUser = line.role == MessageRole.USER
                        Text(
                            text = "${if (isUser) uiState.preferences.displayName else "JARVIS"}: ${line.text}",
                            style = MaterialTheme.typography.bodyMedium,
                            color = if (isUser) MaterialTheme.colorScheme.onSurfaceVariant else JarvisCyan,
                            fontWeight = if (isUser) FontWeight.Normal else FontWeight.Medium
                        )
                    }
                    if (uiState.liveUserDraft.isNotBlank()) {
                        item {
                            Text(
                                text = "${uiState.preferences.displayName}: ${uiState.liveUserDraft}",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                    if (uiState.liveAiDraft.isNotBlank()) {
                        item {
                            Text(
                                text = "JARVIS: ${uiState.liveAiDraft}",
                                style = MaterialTheme.typography.bodyMedium,
                                color = JarvisCyan
                            )
                        }
                    }
                }
            }
        }

        // Primary controls
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            if (!isActive) {
                Button(
                    onClick = requestAndStart,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(56.dp),
                    shape = RoundedCornerShape(16.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = JarvisBlue)
                ) {
                    Icon(Icons.Default.Mic, contentDescription = null, tint = Color.White)
                    Spacer(Modifier.size(10.dp))
                    Text(
                        text = if (uiState.voiceState == VoiceConnectionState.ERROR) {
                            if (isHi) "पुनः कनेक्ट करें" else "Reconnect Voice"
                        } else {
                            if (isHi) "वॉइस बातचीत शुरू करें" else "Start Live Voice"
                        },
                        color = Color.White
                    )
                }
            } else {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = onToggleMute,
                        modifier = Modifier.weight(1f).height(48.dp),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Icon(
                            if (uiState.isMicMuted) Icons.Default.MicOff else Icons.Default.Mic,
                            contentDescription = "Mute",
                            tint = if (uiState.isMicMuted) JarvisWarning else JarvisCyan,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                    OutlinedButton(
                        onClick = onToggleSpeaker,
                        modifier = Modifier.weight(1f).height(48.dp),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Icon(
                            if (uiState.isSpeakerMuted) Icons.Default.VolumeOff else Icons.Default.VolumeUp,
                            contentDescription = "Speaker",
                            modifier = Modifier.size(18.dp)
                        )
                    }
                    if (uiState.voiceState == VoiceConnectionState.SPEAKING) {
                        OutlinedButton(
                            onClick = onInterrupt,
                            modifier = Modifier.weight(1f).height(48.dp),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Default.PanTool, contentDescription = "Interrupt", modifier = Modifier.size(18.dp))
                        }
                    } else {
                        OutlinedButton(
                            onClick = requestAndStart,
                            modifier = Modifier.weight(1f).height(48.dp),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Default.Refresh, contentDescription = "Reconnect", modifier = Modifier.size(18.dp))
                        }
                    }
                    Button(
                        onClick = onStopVoice,
                        modifier = Modifier.weight(1.2f).height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = JarvisError)
                    ) {
                        Icon(Icons.Default.CallEnd, contentDescription = "End conversation", tint = Color.White)
                    }
                }
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Icon(
                    Icons.Default.Security,
                    contentDescription = null,
                    tint = JarvisCyan,
                    modifier = Modifier.size(14.dp)
                )
                Text(
                    text = if (isHi) {
                        "ऐप बैकग्राउंड में जाने पर माइक अपने आप म्यूट हो जाता है।"
                    } else {
                        "Mic auto-mutes whenever the app moves to the background."
                    },
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }

    if (showPermissionRationale) {
        AlertDialog(
            onDismissRequest = { showPermissionRationale = false },
            title = { Text(if (isHi) "माइक्रोफ़ोन अनुमति" else "Microphone permission") },
            text = {
                Text(
                    if (isHi) {
                        "JARVIS AI केवल सक्रिय वॉइस सत्र में ही आपकी आवाज़ सुनता है। यह कभी गुप्त रूप से या बैकग्राउंड में रिकॉर्ड नहीं करता।"
                    } else {
                        "JARVIS AI uses your microphone strictly during an active voice session. It never records secretly or in the background."
                    }
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    showPermissionRationale = false
                    permissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                }) {
                    Text(if (isHi) "अनुमति दें" else "Allow")
                }
            },
            dismissButton = {
                TextButton(onClick = { showPermissionRationale = false }) {
                    Text(if (isHi) "रद्द करें" else "Cancel")
                }
            }
        )
    }
}
