package com.jarvisai.app.ui.screens

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.jarvisai.app.data.model.SupportedLanguages
import com.jarvisai.app.ui.components.JarvisOrb
import com.jarvisai.app.ui.theme.JarvisBlue
import com.jarvisai.app.ui.theme.JarvisCyan
import com.jarvisai.app.ui.theme.JarvisWarning

private enum class AuthMode { WELCOME, LOGIN, REGISTER, FORGOT }

@Composable
fun AuthScreen(
    languageCode: String,
    onLanguageSelected: (String) -> Unit,
    onContinueGuest: (String?) -> Unit
) {
    val isHi = languageCode == "hi"
    val lang = SupportedLanguages.byCode(languageCode)

    var mode by remember { mutableStateOf(AuthMode.WELCOME) }
    var displayName by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var errorText by remember { mutableStateOf<String?>(null) }
    var firebaseNotice by remember { mutableStateOf<String?>(null) }

    val emailPattern = remember { Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$") }
    val notConfiguredMsg = if (isHi) {
        "Firebase Authentication अभी कनेक्ट नहीं है। पासवर्ड कभी लोकल रूप से स्टोर नहीं किए जाते — कृपया नीचे लोकल गेस्ट मोड से जारी रखें या README के अनुसार google-services.json जोड़ें।"
    } else {
        "Firebase Authentication is not connected in this project yet. Credentials are never stored locally. Continue in Local Guest Mode below or add google-services.json per README.md."
    }

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = MaterialTheme.colorScheme.background
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 32.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Top bar with quick Hindi / English switch
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "JARVIS AI",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground
                )
                TextButton(
                    onClick = { onLanguageSelected(if (isHi) "en" else "hi") }
                ) {
                    Text(
                        text = if (isHi) "English" else "हिन्दी",
                        color = JarvisCyan
                    )
                }
            }

            Spacer(Modifier.height(16.dp))

            // Honest Firebase status notice
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                color = JarvisWarning.copy(alpha = 0.09f),
                border = BorderStroke(1.dp, JarvisWarning.copy(alpha = 0.35f))
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.Top
                ) {
                    Icon(
                        imageVector = Icons.Default.Info,
                        contentDescription = null,
                        tint = JarvisWarning
                    )
                    Text(
                        text = if (isHi) {
                            "क्लाउड लॉगिन के लिए Firebase वैकल्पिक है। अभी आप लोकल गेस्ट मोड में चैट और लाइव वॉइस उपयोग कर सकते हैं।"
                        } else {
                            "Firebase Auth is not yet linked. Use Local Guest Mode to chat and talk with JARVIS AI via your backend."
                        },
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
            }

            Spacer(Modifier.height(24.dp))

            if (mode == AuthMode.WELCOME) {
                JarvisOrb(size = 156.dp)
                Spacer(Modifier.height(20.dp))
                Text(
                    text = if (isHi) "JARVIS AI में स्वागत है" else "Welcome to JARVIS AI",
                    style = MaterialTheme.typography.headlineMedium,
                    textAlign = TextAlign.Center
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    text = lang.welcomeGreeting,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center
                )
                Spacer(Modifier.height(24.dp))

                OutlinedTextField(
                    value = displayName,
                    onValueChange = { displayName = it.take(60) },
                    label = { Text(if (isHi) "आपका नाम (वैकल्पिक)" else "Display name (optional)") },
                    leadingIcon = { Icon(Icons.Default.Person, contentDescription = null) },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                )

                Spacer(Modifier.height(14.dp))

                Button(
                    onClick = { onContinueGuest(displayName.trim().ifBlank { null }) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(52.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = JarvisBlue)
                ) {
                    Text(
                        text = if (isHi) "लोकल गेस्ट मोड में शुरू करें" else "Continue in Local Guest Mode",
                        color = Color.White
                    )
                }

                Spacer(Modifier.height(18.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    OutlinedButton(
                        onClick = {
                            mode = AuthMode.LOGIN
                            errorText = null
                            firebaseNotice = null
                        },
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Text(if (isHi) "लॉगिन" else "Log in")
                    }
                    OutlinedButton(
                        onClick = {
                            mode = AuthMode.REGISTER
                            errorText = null
                            firebaseNotice = null
                        },
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Text(if (isHi) "अकाउंट बनाएं" else "Sign up")
                    }
                }
            } else {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(20.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                ) {
                    Column(
                        modifier = Modifier.padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconButton(onClick = {
                                mode = AuthMode.WELCOME
                                password = ""
                                errorText = null
                                firebaseNotice = null
                            }) {
                                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                            }
                            Text(
                                text = when (mode) {
                                    AuthMode.LOGIN -> if (isHi) "लॉगिन करें" else "Log in"
                                    AuthMode.REGISTER -> if (isHi) "नया अकाउंट" else "Create account"
                                    AuthMode.FORGOT -> if (isHi) "पासवर्ड रीसेट" else "Reset password"
                                    AuthMode.WELCOME -> ""
                                },
                                style = MaterialTheme.typography.headlineMedium
                            )
                        }

                        if (mode == AuthMode.REGISTER) {
                            OutlinedTextField(
                                value = displayName,
                                onValueChange = { displayName = it.take(60) },
                                label = { Text(if (isHi) "पूरा नाम" else "Display name") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp)
                            )
                        }

                        OutlinedTextField(
                            value = email,
                            onValueChange = { email = it.trim() },
                            label = { Text(if (isHi) "ईमेल पता" else "Email address") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        )

                        if (mode != AuthMode.FORGOT) {
                            OutlinedTextField(
                                value = password,
                                onValueChange = { password = it },
                                label = { Text(if (isHi) "पासवर्ड" else "Password") },
                                singleLine = true,
                                visualTransformation = PasswordVisualTransformation(),
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp)
                            )
                        }

                        errorText?.let { err ->
                            Text(
                                text = err,
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }

                        firebaseNotice?.let { note ->
                            Text(
                                text = note,
                                color = JarvisWarning,
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }

                        Button(
                            onClick = {
                                errorText = null
                                firebaseNotice = null
                                if (mode == AuthMode.REGISTER && displayName.trim().length < 2) {
                                    errorText = if (isHi) "कृपया मान्य नाम दर्ज करें।" else "Please enter your name."
                                    return@Button
                                }
                                if (!emailPattern.matches(email)) {
                                    errorText = if (isHi) "कृपया मान्य ईमेल दर्ज करें।" else "Please enter a valid email address."
                                    return@Button
                                }
                                if (mode == AuthMode.LOGIN && password.length < 6) {
                                    errorText = if (isHi) "पासवर्ड कम से कम 6 अक्षरों का हो।" else "Password must be at least 6 characters."
                                    return@Button
                                }
                                if (mode == AuthMode.REGISTER && (password.length < 8 || !password.any { it.isDigit() })) {
                                    errorText = if (isHi) "कम से कम 8 अक्षर और 1 अंक शामिल करें।" else "Use at least 8 characters including a number."
                                    return@Button
                                }
                                // Clear sensitive input immediately; never fake login without Firebase Auth
                                password = ""
                                firebaseNotice = notConfiguredMsg
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(50.dp),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = JarvisBlue)
                        ) {
                            Text(
                                when (mode) {
                                    AuthMode.LOGIN -> if (isHi) "लॉगिन करें" else "Log in"
                                    AuthMode.REGISTER -> if (isHi) "अकाउंट बनाएं" else "Create account"
                                    AuthMode.FORGOT -> if (isHi) "रीसेट लिंक भेजें" else "Send reset link"
                                    AuthMode.WELCOME -> ""
                                }
                            )
                        }

                        if (mode == AuthMode.LOGIN) {
                            TextButton(
                                onClick = {
                                    mode = AuthMode.FORGOT
                                    errorText = null
                                    firebaseNotice = null
                                },
                                modifier = Modifier.align(Alignment.End)
                            ) {
                                Text(if (isHi) "पासवर्ड भूल गए?" else "Forgot password?", color = JarvisCyan)
                            }
                        }
                    }
                }
            }
        }
    }
}
