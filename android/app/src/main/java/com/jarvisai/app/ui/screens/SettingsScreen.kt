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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.jarvisai.app.BuildConfig
import com.jarvisai.app.data.model.SupportedLanguages
import com.jarvisai.app.data.model.SupportedVoices
import com.jarvisai.app.data.model.UserPreferences
import com.jarvisai.app.ui.theme.JarvisBlue
import com.jarvisai.app.ui.theme.JarvisCyan
import com.jarvisai.app.ui.theme.JarvisError
import com.jarvisai.app.viewmodel.JarvisUiState

@Composable
fun SettingsScreen(
    uiState: JarvisUiState,
    onUpdatePreferences: ((UserPreferences) -> UserPreferences) -> Unit,
    onOpenAccessibilitySettings: () -> Unit,
    onOpenActivityLog: () -> Unit,
    onClearHistory: () -> Unit,
    onClearActivityLogs: () -> Unit,
    onSignOut: () -> Unit
) {
    val prefs = uiState.preferences
    val isHi = uiState.isHindi
    val currentLang = SupportedLanguages.byCode(prefs.languageCode)

    var nameDraft by remember(prefs.displayName) { mutableStateOf(prefs.displayName) }
    var langMenuOpen by remember { mutableStateOf(false) }
    var voiceMenuOpen by remember { mutableStateOf(false) }
    var confirmClear by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(
            text = if (isHi) "सेटिंग्स और प्रोफ़ाइल" else "Settings & Profile",
            style = MaterialTheme.typography.headlineMedium
        )

        // Profile section
        SectionCard(title = if (isHi) "प्रोफ़ाइल" else "Profile") {
            OutlinedTextField(
                value = nameDraft,
                onValueChange = { nameDraft = it.take(60) },
                label = { Text(if (isHi) "प्रदर्शन नाम" else "Display name") },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            Button(
                onClick = { onUpdatePreferences { it.copy(displayName = nameDraft.trim().ifBlank { "Guest User" }) } },
                colors = ButtonDefaults.buttonColors(containerColor = JarvisBlue),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text(if (isHi) "नाम सहेजें" else "Save name", color = Color.White)
            }
        }

        // Language & Voice section
        SectionCard(title = if (isHi) "भाषा और आवाज़" else "Language & Voice") {
            Column {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { langMenuOpen = true }
                        .padding(vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(if (isHi) "पसंदीदा भाषा" else "Preferred language")
                    Text(
                        "${currentLang.nativeName} (${currentLang.name})",
                        color = JarvisCyan,
                        style = MaterialTheme.typography.bodyMedium
                    )
                }
                DropdownMenu(expanded = langMenuOpen, onDismissRequest = { langMenuOpen = false }) {
                    SupportedLanguages.all.forEach { option ->
                        DropdownMenuItem(
                            text = { Text("${option.nativeName} — ${option.name}${if (option.isRtl) " (RTL)" else ""}") },
                            onClick = {
                                onUpdatePreferences { it.copy(languageCode = option.code) }
                                langMenuOpen = false
                            }
                        )
                    }
                }
            }

            Column {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { voiceMenuOpen = true }
                        .padding(vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(if (isHi) "लाइव वॉइस चुनें" else "Assistant voice")
                    Text(prefs.voiceName, color = JarvisCyan, style = MaterialTheme.typography.bodyMedium)
                }
                DropdownMenu(expanded = voiceMenuOpen, onDismissRequest = { voiceMenuOpen = false }) {
                    SupportedVoices.all.forEach { preset ->
                        DropdownMenuItem(
                            text = { Text("${preset.id} · ${preset.description}") },
                            onClick = {
                                onUpdatePreferences { it.copy(voiceName = preset.id) }
                                voiceMenuOpen = false
                            }
                        )
                    }
                }
            }
        }

        // Appearance & Privacy
        SectionCard(title = if (isHi) "थीम और गोपनीयता" else "Theme & Privacy") {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(if (isHi) "डार्क नेवी थीम" else "Dark navy theme")
                Switch(
                    checked = prefs.darkTheme,
                    onCheckedChange = { dark -> onUpdatePreferences { it.copy(darkTheme = dark) } }
                )
            }
            Spacer(Modifier.height(6.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(if (isHi) "डिवाइस पर चैट सहेजें" else "Save local chat history")
                Switch(
                    checked = prefs.saveLocalHistory,
                    onCheckedChange = { save -> onUpdatePreferences { it.copy(saveLocalHistory = save) } }
                )
            }
            Spacer(Modifier.height(10.dp))
            OutlinedButton(
                onClick = { confirmClear = true },
                enabled = uiState.conversations.isNotEmpty(),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    if (isHi) "सभी सहेजी गई चैट हटाएं (${uiState.conversations.size})"
                    else "Clear saved conversations (${uiState.conversations.size})",
                    color = if (uiState.conversations.isNotEmpty()) JarvisError else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        // Phone Control Security & Accessibility
        SectionCard(title = if (isHi) "फ़ोन कंट्रोल सुरक्षा और एक्सेसिबिलिटी" else "Phone Control Security") {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(if (isHi) "बायोमेट्रिक / PIN सुरक्षा" else "Biometric / PIN guard")
                    Text(
                        text = if (isHi) "कॉल, SMS और फ़ाइल डिलीट से पहले सत्यापन" else "Verify before calls, SMS, and file deletion",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Switch(
                    checked = prefs.requireBiometricForSensitive,
                    onCheckedChange = { enabled ->
                        onUpdatePreferences { it.copy(requireBiometricForSensitive = enabled) }
                    }
                )
            }
            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(if (isHi) "कमांड के उत्तर बोलकर सुनाएं" else "Speak command replies (TTS)")
                    Text(
                        text = if (isHi) "Android Text-to-Speech से पुष्टि" else "Natural voice confirmation after commands",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Switch(
                    checked = prefs.speakCommandReplies,
                    onCheckedChange = { enabled ->
                        onUpdatePreferences { it.copy(speakCommandReplies = enabled) }
                    }
                )
            }
            Spacer(Modifier.height(10.dp))
            Text(
                text = if (uiState.deviceStatus.accessibilityEnabled) {
                    if (isHi) "वैकल्पिक नेविगेशन सहायक: चालू (केवल Home/Back/Recents)" else "Optional Navigation Helper: ON (Home/Back/Recents only)"
                } else {
                    if (isHi) "वैकल्पिक नेविगेशन सहायक: बंद (उपयोगकर्ता द्वारा नियंत्रित)" else "Optional Navigation Helper: OFF (user-controlled)"
                },
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(Modifier.height(8.dp))
            OutlinedButton(
                onClick = onOpenAccessibilitySettings,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (isHi) "Android Accessibility सेटिंग्स" else "Manage Accessibility Helper")
            }
            Spacer(Modifier.height(8.dp))
            OutlinedButton(
                onClick = onOpenActivityLog,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    if (isHi) "गतिविधि इतिहास देखें (${uiState.activityLogs.size})"
                    else "Review Activity Log (${uiState.activityLogs.size})"
                )
            }
            if (uiState.activityLogs.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                TextButton(
                    onClick = onClearActivityLogs,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        if (isHi) "गतिविधि इतिहास साफ़ करें" else "Clear Activity Log",
                        color = JarvisError
                    )
                }
            }
        }

        // Security & Backend Info
        SectionCard(title = if (isHi) "सुरक्षा और बैकएंड" else "Security & Backend") {
            Text(
                text = "Backend: ${BuildConfig.BACKEND_BASE_URL}",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = if (isHi) {
                    "कोई भी Gemini API कुंजी Android APK में स्टोर नहीं होती। सभी AI अनुरोध आपके सुरक्षित सर्वर से होकर जाते हैं। JARVIS कभी पासवर्ड, PIN, OTP या अन्य ऐप्स के निजी संदेश नहीं पढ़ता।"
                } else {
                    "No Gemini API keys are stored in this Android APK. All AI requests flow through your secure backend server. JARVIS never collects passwords, PINs, OTPs, or reads other apps' private messages."
                },
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(Modifier.height(12.dp))
            OutlinedButton(
                onClick = onSignOut,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (isHi) "बाहर निकलें (वेलकम स्क्रीन)" else "Sign out to Welcome")
            }
        }

        Spacer(Modifier.height(16.dp))
    }

    if (confirmClear) {
        AlertDialog(
            onDismissRequest = { confirmClear = false },
            title = { Text(if (isHi) "सभी चैट हटाएं?" else "Clear all history?") },
            text = {
                Text(
                    if (isHi) "इस डिवाइस की सभी बातचीत स्थायी रूप से हट जाएंगी।"
                    else "All locally saved conversations will be permanently deleted."
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    onClearHistory()
                    confirmClear = false
                }) {
                    Text(if (isHi) "हटाएं" else "Clear", color = JarvisError)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmClear = false }) {
                    Text(if (isHi) "रद्द करें" else "Cancel")
                }
            }
        )
    }
}

@Composable
private fun SectionCard(
    title: String,
    content: @Composable () -> Unit
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface
            )
            Spacer(Modifier.height(10.dp))
            content()
        }
    }
}
