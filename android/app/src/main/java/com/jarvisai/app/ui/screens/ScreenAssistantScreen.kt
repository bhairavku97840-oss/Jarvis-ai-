package com.jarvisai.app.ui.screens

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.os.Build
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Screenshot
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.jarvisai.app.ui.theme.JarvisCyan
import com.jarvisai.app.ui.theme.JarvisError
import com.jarvisai.app.ui.theme.JarvisSuccess
import com.jarvisai.app.viewmodel.JarvisUiState

/**
 * User-controlled Screen Assistant powered by Android MediaProjection.
 * Always displays the official Android consent dialog, shows a visible foreground
 * notification, captures ONE single frame, stops projection immediately, and refuses
 * to extract passwords, PINs, or OTP codes.
 */
@Composable
fun ScreenAssistantScreen(
    uiState: JarvisUiState,
    onBack: () -> Unit,
    onQuestionChange: (String) -> Unit,
    onConsentGranted: (Int, Intent) -> Unit,
    onConsentDenied: () -> Unit,
    onClearResult: () -> Unit
) {
    val context = LocalContext.current
    val isHi = uiState.isHindi

    val projectionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val data = result.data
        if (result.resultCode == Activity.RESULT_OK && data != null) {
            onConsentGranted(result.resultCode, data)
        } else {
            onConsentDenied()
        }
    }

    val notificationPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {
        val mgr = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        projectionLauncher.launch(mgr.createScreenCaptureIntent())
    }

    fun requestConsentedCapture() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context, Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                return
            }
        }
        val mgr = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        projectionLauncher.launch(mgr.createScreenCaptureIntent())
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.Default.ArrowBack, contentDescription = "Back")
            }
            Text(
                text = if (isHi) "स्क्रीन असिस्टेंट (MediaProjection)" else "Screen Assistant (MediaProjection)",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold
            )
        }

        Surface(
            shape = RoundedCornerShape(16.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, JarvisCyan.copy(alpha = 0.35f))
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Default.Shield, null, tint = JarvisSuccess)
                    Text(
                        text = if (isHi) "गोपनीयता-प्रथम सिंगल-फ़्रेम कैप्चर" else "Privacy-First Single-Frame Capture",
                        style = MaterialTheme.typography.titleMedium
                    )
                }
                Text(
                    text = if (isHi) {
                        "• Android हर बार आपकी स्पष्ट अनुमति मांगेगा।\n• केवल एक स्क्रीन फ़्रेम लिया जाता है और तुरंत बंद हो जाता है।\n• पासवर्ड, PIN, OTP और बैंकिंग/सुरक्षित विंडो को न तो पढ़ा जाता है और न ही सहेजा जाता है।"
                    } else {
                        "• Android asks for your explicit consent every time.\n• Captures ONE single frame with a visible notification, then stops immediately.\n• Passwords, PINs, OTPs, and FLAG_SECURE protected windows are never read or saved."
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                OutlinedTextField(
                    value = uiState.screenQuestion,
                    onValueChange = onQuestionChange,
                    modifier = Modifier.fillMaxWidth(),
                    label = {
                        Text(if (isHi) "आप क्या जानना चाहते हैं? (वैकल्पिक)" else "Question about screen (optional)")
                    },
                    placeholder = {
                        Text(if (isHi) "उदा. इस स्क्रीन को सरल हिन्दी में समझाएं" else "e.g. Summarize what is shown here")
                    },
                    shape = RoundedCornerShape(12.dp)
                )

                val busy = uiState.isCapturingScreen || uiState.isAnalyzingScreen
                Button(
                    onClick = { requestConsentedCapture() },
                    enabled = !busy,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    if (busy) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text(
                            if (uiState.isCapturingScreen) {
                                if (isHi) "स्क्रीन फ़्रेम लिया जा रहा है..." else "Capturing single frame..."
                            } else {
                                if (isHi) "Gemini विश्लेषण कर रहा है..." else "Analyzing with Gemini..."
                            }
                        )
                    } else {
                        Icon(Icons.Default.Screenshot, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(if (isHi) "सहमति से स्क्रीन समझाएं" else "Capture & Explain Screen")
                    }
                }
            }
        }

        uiState.screenError?.let { err ->
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = JarvisError.copy(alpha = 0.14f),
                border = BorderStroke(1.dp, JarvisError.copy(alpha = 0.5f))
            ) {
                Text(
                    text = err,
                    modifier = Modifier.padding(14.dp),
                    color = JarvisError,
                    style = MaterialTheme.typography.bodyMedium
                )
            }
        }

        uiState.screenExplanation?.let { explanation ->
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = if (isHi) "स्क्रीन व्याख्या" else "Screen Explanation",
                        style = MaterialTheme.typography.titleMedium,
                        color = JarvisCyan
                    )
                    Text(
                        text = explanation,
                        style = MaterialTheme.typography.bodyLarge
                    )
                    uiState.screenPrivacyNotice?.let { note ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Default.Lock, null, tint = JarvisSuccess, modifier = Modifier.size(14.dp))
                            Text(
                                text = note,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                    OutlinedButton(onClick = onClearResult, shape = RoundedCornerShape(10.dp)) {
                        Text(if (isHi) "परिणाम साफ़ करें" else "Clear Result")
                    }
                }
            }
        }

        Spacer(Modifier.height(16.dp))
    }
}
