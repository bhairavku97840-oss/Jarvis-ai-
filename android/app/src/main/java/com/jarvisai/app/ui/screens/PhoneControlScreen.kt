package com.jarvisai.app.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccessibilityNew
import androidx.compose.material.icons.filled.Alarm
import androidx.compose.material.icons.filled.Apps
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.BatteryChargingFull
import androidx.compose.material.icons.filled.BatteryStd
import androidx.compose.material.icons.filled.Bluetooth
import androidx.compose.material.icons.filled.Brightness6
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Contacts
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Navigation
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Screenshot
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Send
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Sms
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.ViewCarousel
import androidx.compose.material.icons.filled.Wifi
import androidx.compose.material.icons.filled.WifiOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.jarvisai.app.data.model.InstalledAppInfo
import com.jarvisai.app.ui.theme.JarvisBlue
import com.jarvisai.app.ui.theme.JarvisCyan
import com.jarvisai.app.ui.theme.JarvisError
import com.jarvisai.app.ui.theme.JarvisSuccess
import com.jarvisai.app.ui.theme.JarvisWarning
import com.jarvisai.app.viewmodel.JarvisUiState

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PhoneControlScreen(
    uiState: JarvisUiState,
    onCommandDraftChange: (String) -> Unit,
    onSubmitCommand: (String?) -> Unit,
    onStartDictation: () -> Unit,
    onStopDictation: () -> Unit,
    onEmergencyStop: () -> Unit,
    onDismissBanner: () -> Unit,
    onLaunchUtility: (String) -> Unit,
    onAppSearchChange: (String) -> Unit,
    onLaunchApp: (InstalledAppInfo) -> Unit,
    onRefreshApps: () -> Unit,
    onRefreshDeviceStatus: () -> Unit,
    onSearchContacts: (String) -> Unit,
    onOpenDialer: (String) -> Unit,
    onRequestCall: (String, String) -> Unit,
    onUpdateSms: (String?, String?, String?) -> Unit,
    onRequestSmsConfirm: () -> Unit,
    onShareText: (String) -> Unit,
    onRunQuickAutomation: (String, String, Int, Int, Int) -> Unit,
    onReplayPlan: () -> Unit,
    onOpenFiles: () -> Unit,
    onOpenScreenAssistant: () -> Unit,
    onOpenActivityLog: () -> Unit,
    onOpenLiveVoice: () -> Unit
) {
    val context = LocalContext.current
    val isHi = uiState.isHindi
    var selectedSection by remember { mutableIntStateOf(0) }
    var dialInput by remember { mutableStateOf("") }
    var navDestination by remember { mutableStateOf("") }
    var eventTitle by remember { mutableStateOf("") }
    var alarmHour by remember { mutableStateOf("7") }
    var alarmMin by remember { mutableStateOf("0") }
    var timerMinutes by remember { mutableStateOf("5") }
    var shareDraft by remember { mutableStateOf("") }

    val micPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) onStartDictation()
    }

    val contactsPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { perms ->
        if (perms[Manifest.permission.READ_CONTACTS] == true) {
            onSearchContacts(uiState.contactSearchQuery)
        }
        onRefreshDeviceStatus()
    }

    val hasContactsPerm = ContextCompat.checkSelfPermission(
        context, Manifest.permission.READ_CONTACTS
    ) == PackageManager.PERMISSION_GRANTED

    val sections = listOf(
        if (isHi) "कमांड" else "Command",
        if (isHi) "ऐप्स" else "Apps",
        if (isHi) "कॉल/SMS" else "Call & SMS",
        if (isHi) "ऑटोमेशन" else "Automate",
        if (isHi) "सिस्टम" else "System"
    )

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Spacer(Modifier.height(4.dp))
            // Feedback banner (honest result of latest action)
            uiState.lastFeedbackBanner?.let { msg ->
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = if (uiState.lastFeedbackIsError) JarvisError.copy(alpha = 0.14f) else JarvisCyan.copy(alpha = 0.12f),
                    border = BorderStroke(
                        1.dp,
                        if (uiState.lastFeedbackIsError) JarvisError.copy(alpha = 0.5f) else JarvisCyan.copy(alpha = 0.4f)
                    )
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = msg,
                            style = MaterialTheme.typography.bodyMedium,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(onClick = onDismissBanner) {
                            Text(if (isHi) "ठीक" else "OK", color = JarvisCyan)
                        }
                    }
                }
            }
        }

        // Sub-navigation quick row + links to Files / Screen / Log
        item {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                sections.forEachIndexed { idx, label ->
                    val active = selectedSection == idx
                    Surface(
                        onClick = { selectedSection = idx },
                        shape = RoundedCornerShape(10.dp),
                        color = if (active) JarvisBlue else MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, if (active) JarvisCyan else MaterialTheme.colorScheme.outline)
                    ) {
                        Text(
                            text = label,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            style = MaterialTheme.typography.labelMedium,
                            color = if (active) Color.White else MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
            }
        }

        // Dedicated Android tools shortcut row (SAF Files, MediaProjection Screen, Activity Log)
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                ToolShortcutCard(
                    icon = Icons.Default.FolderOpen,
                    label = if (isHi) "फ़ाइलें (SAF)" else "Files",
                    onClick = onOpenFiles,
                    modifier = Modifier.weight(1f)
                )
                ToolShortcutCard(
                    icon = Icons.Default.Screenshot,
                    label = if (isHi) "स्क्रीन AI" else "Screen AI",
                    onClick = onOpenScreenAssistant,
                    modifier = Modifier.weight(1f)
                )
                ToolShortcutCard(
                    icon = Icons.Default.History,
                    label = if (isHi) "लॉग (${uiState.activityLogs.size})" else "Log (${uiState.activityLogs.size})",
                    onClick = onOpenActivityLog,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        when (selectedSection) {
            // 0: Voice Command & Gemini Intent Planner
            0 -> {
                item {
                    Surface(
                        shape = RoundedCornerShape(18.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, JarvisCyan.copy(alpha = 0.35f))
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Text(
                                text = if (isHi) "वॉइस और कमांड कंट्रोल (Gemini AI)" else "Voice & Command Control (Gemini AI)",
                                style = MaterialTheme.typography.titleMedium,
                                color = JarvisCyan
                            )
                            Text(
                                text = if (isHi) {
                                    "हिन्दी, Hinglish या English में बोलें या लिखें। कॉल, SMS और फ़ाइल डिलीट से पहले पुष्टि ज़रूर मांगी जाएगी। 'रुको' या STOP से सब तुरंत रुकेगा।"
                                } else {
                                    "Speak or type commands in Hindi, Hinglish, or English. Calls, SMS, and deletions always require confirmation. Say 'STOP' or tap STOP to abort."
                                },
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )

                            OutlinedTextField(
                                value = uiState.commandDraft,
                                onValueChange = onCommandDraftChange,
                                modifier = Modifier.fillMaxWidth(),
                                placeholder = {
                                    Text(
                                        if (isHi) "उदा. सुबह 7 बजे अलार्म लगाओ और YouTube खोलो"
                                        else "e.g. Set a 7 AM alarm and open YouTube"
                                    )
                                },
                                shape = RoundedCornerShape(14.dp),
                                maxLines = 3
                            )

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Button(
                                    onClick = {
                                        if (uiState.isDictatingCommand) {
                                            onStopDictation()
                                        } else {
                                            val granted = ContextCompat.checkSelfPermission(
                                                context, Manifest.permission.RECORD_AUDIO
                                            ) == PackageManager.PERMISSION_GRANTED
                                            if (granted) onStartDictation()
                                            else micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                        }
                                    },
                                    modifier = Modifier.weight(1f),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = if (uiState.isDictatingCommand) JarvisWarning else JarvisBlue
                                    ),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Icon(
                                        if (uiState.isDictatingCommand) Icons.Default.Stop else Icons.Default.Mic,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(Modifier.width(6.dp))
                                    Text(
                                        if (uiState.isDictatingCommand) {
                                            if (isHi) "सुन रहा हूँ..." else "Listening..."
                                        } else {
                                            if (isHi) "बोलें" else "Speak"
                                        }
                                    )
                                }

                                Button(
                                    onClick = { onSubmitCommand(null) },
                                    enabled = uiState.commandDraft.isNotBlank() && !uiState.isPlanningIntent,
                                    modifier = Modifier.weight(1f),
                                    colors = ButtonDefaults.buttonColors(containerColor = JarvisCyan, contentColor = Color.Black),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    if (uiState.isPlanningIntent) {
                                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = Color.Black)
                                    } else {
                                        Icon(Icons.Default.Send, contentDescription = null, modifier = Modifier.size(18.dp))
                                    }
                                    Spacer(Modifier.width(6.dp))
                                    Text(if (isHi) "चलाएं" else "Run")
                                }
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                TextButton(onClick = onOpenLiveVoice) {
                                    Text(if (isHi) "Gemini Live दो-तरफ़ा वॉइस →" else "Gemini Live 2-way voice →", color = JarvisCyan)
                                }
                                TextButton(onClick = onEmergencyStop) {
                                    Text(if (isHi) "आपातकालीन STOP" else "Emergency STOP", color = JarvisError)
                                }
                            }
                        }
                    }
                }

                // Example Hindi & English commands
                item {
                    Text(
                        text = if (isHi) "त्वरित उदाहरण कमांड" else "Sample Commands",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(Modifier.height(6.dp))
                    val samples = if (isHi) {
                        listOf(
                            "YouTube खोलो",
                            "सुबह 7 बजे अलार्म लगाओ",
                            "बैटरी और इंटरनेट स्टेटस बताओ",
                            "Wi-Fi सेटिंग्स खोलो",
                            "मेरी स्क्रीन समझाओ",
                            "5 मिनट का टाइमर लगाओ और WhatsApp खोलो"
                        )
                    } else {
                        listOf(
                            "Open YouTube",
                            "Set alarm for 7:00 AM",
                            "Check battery and internet status",
                            "Open Wi-Fi settings",
                            "Explain my screen",
                            "Set a 5 minute timer and open WhatsApp"
                        )
                    }
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        samples.forEach { sample ->
                            OutlinedButton(
                                onClick = { onSubmitCommand(sample) },
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Text(sample, style = MaterialTheme.typography.labelMedium)
                            }
                        }
                    }
                }

                // Last planned intent breakdown
                uiState.lastIntentPlan?.let { plan ->
                    item {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = if (isHi) "अंतिम कमांड योजना" else "Last Planned Intent",
                                        style = MaterialTheme.typography.titleMedium
                                    )
                                    if (plan.steps.isNotEmpty()) {
                                        TextButton(onClick = onReplayPlan) {
                                            Icon(Icons.Default.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Text(if (isHi) "पुनः चलाएं" else "Run steps")
                                        }
                                    }
                                }
                                if (plan.spokenReply.isNotBlank()) {
                                    Text(
                                        text = plan.spokenReply,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = JarvisCyan
                                    )
                                }
                                plan.steps.forEachIndexed { idx, step ->
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant
                                    ) {
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(10.dp),
                                            verticalArrangement = Arrangement.spacedBy(2.dp)
                                        ) {
                                            Text(
                                                text = "${idx + 1}. ${step.title.ifBlank { step.actionType }} [${step.actionType}]",
                                                style = MaterialTheme.typography.labelMedium,
                                                fontWeight = FontWeight.SemiBold
                                            )
                                            if (step.description.isNotBlank()) {
                                                Text(
                                                    text = step.description,
                                                    style = MaterialTheme.typography.bodyMedium,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                            if (step.requiresConfirmation) {
                                                Text(
                                                    text = if (step.requiresBiometric) {
                                                        "Requires confirmation + biometric/PIN"
                                                    } else "Requires user confirmation",
                                                    style = MaterialTheme.typography.labelMedium,
                                                    color = JarvisWarning
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // 1: Phone App Control & Navigation
            1 -> {
                item {
                    SectionCard(title = if (isHi) "त्वरित ऐप्स और यूटिलिटीज़" else "Quick Apps & Utilities") {
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            QuickActionBtn(Icons.Default.CameraAlt, if (isHi) "कैमरा" else "Camera") { onLaunchUtility("camera") }
                            QuickActionBtn(Icons.Default.PhotoLibrary, if (isHi) "गैलरी" else "Gallery") { onLaunchUtility("gallery") }
                            QuickActionBtn(Icons.Default.Calculate, if (isHi) "कैलकुलेटर" else "Calculator") { onLaunchUtility("calculator") }
                            QuickActionBtn(Icons.Default.Language, if (isHi) "ब्राउज़र" else "Browser") { onLaunchUtility("browser") }
                            QuickActionBtn(Icons.Default.PlayArrow, "YouTube") { onLaunchUtility("youtube") }
                            QuickActionBtn(Icons.Default.Sms, "WhatsApp") { onLaunchUtility("whatsapp") }
                            QuickActionBtn(Icons.Default.Navigation, "Maps") { onLaunchUtility("maps") }
                            QuickActionBtn(Icons.Default.Settings, if (isHi) "सेटिंग्स" else "Settings") { onLaunchUtility("settings") }
                        }
                    }
                }

                item {
                    SectionCard(
                        title = if (isHi) "सिस्टम नेविगेशन (वैकल्पिक Accessibility)" else "System Navigation (Optional Accessibility)"
                    ) {
                        Text(
                            text = if (uiState.deviceStatus.accessibilityEnabled) {
                                if (isHi) "JARVIS नेविगेशन सहायक सक्रिय है।" else "JARVIS Navigation Helper is enabled."
                            } else {
                                if (isHi) {
                                    "Home, Back और Recent Apps के लिए वैकल्पिक Accessibility सहायक बंद है। यह कोई पासवर्ड या निजी संदेश नहीं पढ़ता।"
                                } else {
                                    "Optional Navigation Helper is OFF. Enable voluntarily in Accessibility Settings for Home, Back, and Recents. Zero window content reading."
                                }
                            },
                            style = MaterialTheme.typography.bodyMedium,
                            color = if (uiState.deviceStatus.accessibilityEnabled) JarvisSuccess else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(onClick = { onLaunchUtility("nav_back") }, modifier = Modifier.weight(1f)) {
                                Icon(Icons.Default.ArrowBack, null, Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Back")
                            }
                            OutlinedButton(onClick = { onLaunchUtility("nav_home") }, modifier = Modifier.weight(1f)) {
                                Icon(Icons.Default.Home, null, Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Home")
                            }
                            OutlinedButton(onClick = { onLaunchUtility("nav_recents") }, modifier = Modifier.weight(1f)) {
                                Icon(Icons.Default.ViewCarousel, null, Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Recent")
                            }
                        }
                        if (!uiState.deviceStatus.accessibilityEnabled) {
                            TextButton(onClick = { onLaunchUtility("accessibility") }) {
                                Icon(Icons.Default.AccessibilityNew, null, Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(if (isHi) "Accessibility सेटिंग्स खोलें" else "Open Accessibility Settings", color = JarvisCyan)
                            }
                        }
                    }
                }

                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = uiState.appSearchQuery,
                            onValueChange = onAppSearchChange,
                            modifier = Modifier.weight(1f),
                            singleLine = true,
                            leadingIcon = { Icon(Icons.Default.Search, null) },
                            placeholder = { Text(if (isHi) "इंस्टॉल ऐप्स खोजें..." else "Search installed apps...") },
                            shape = RoundedCornerShape(12.dp)
                        )
                        IconButton(onClick = onRefreshApps) {
                            Icon(Icons.Default.Refresh, contentDescription = "Refresh apps")
                        }
                    }
                }

                items(uiState.filteredApps.take(40), key = { it.packageName }) { app ->
                    Surface(
                        onClick = { onLaunchApp(app) },
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                Icon(Icons.Default.Apps, null, tint = JarvisCyan, modifier = Modifier.size(20.dp))
                                Column {
                                    Text(app.label, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
                                    Text(app.packageName, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                            Text(if (isHi) "खोलें" else "Open", color = JarvisCyan, style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }
            }

            // 2: Call, Contacts, SMS & Sharesheet
            2 -> {
                item {
                    SectionCard(title = if (isHi) "कॉल और डायलर (हमेशा पुष्टि के साथ)" else "Calls & Dialer (Always Confirmed)") {
                        Text(
                            text = "${if (isHi) "कॉल स्थिति" else "Call state"}: ${uiState.deviceStatus.callStateLabel}",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        OutlinedTextField(
                            value = dialInput,
                            onValueChange = { dialInput = it },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            placeholder = { Text(if (isHi) "फ़ोन नंबर दर्ज करें" else "Enter phone number") },
                            shape = RoundedCornerShape(12.dp)
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = { onOpenDialer(dialInput) },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Text(if (isHi) "डायलर खोलें" else "Open Dialer")
                            }
                            Button(
                                onClick = { onRequestCall("", dialInput) },
                                enabled = dialInput.isNotBlank(),
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Icon(Icons.Default.Call, null, Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(if (isHi) "कॉल करें" else "Call (Confirm)")
                            }
                        }
                    }
                }

                item {
                    SectionCard(title = if (isHi) "कॉन्टैक्ट्स खोजें" else "Search Contacts") {
                        if (!hasContactsPerm) {
                            Text(
                                text = if (isHi) {
                                    "कॉन्टैक्ट खोजने के लिए READ_CONTACTS अनुमति आवश्यक है। JARVIS कभी चुपचाप कॉल नहीं करता।"
                                } else {
                                    "Grant Contacts permission to search by name. JARVIS never calls or uploads contacts silently."
                                },
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Button(
                                onClick = {
                                    contactsPermLauncher.launch(
                                        arrayOf(
                                            Manifest.permission.READ_CONTACTS,
                                            Manifest.permission.READ_PHONE_STATE
                                        )
                                    )
                                },
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Icon(Icons.Default.Contacts, null, Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(if (isHi) "अनुमति दें" else "Grant Contacts Permission")
                            }
                        } else {
                            OutlinedTextField(
                                value = uiState.contactSearchQuery,
                                onValueChange = onSearchContacts,
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true,
                                leadingIcon = { Icon(Icons.Default.Search, null) },
                                placeholder = { Text(if (isHi) "नाम या नंबर खोजें..." else "Search name or number...") },
                                shape = RoundedCornerShape(12.dp)
                            )
                            uiState.contacts.take(10).forEach { c ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(c.displayName, fontWeight = FontWeight.Medium)
                                        Text(c.phoneNumber, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Row {
                                        IconButton(onClick = { onRequestCall(c.displayName, c.phoneNumber) }) {
                                            Icon(Icons.Default.Call, contentDescription = "Call", tint = JarvisSuccess)
                                        }
                                        IconButton(onClick = { onUpdateSms(c.displayName, c.phoneNumber, null) }) {
                                            Icon(Icons.Default.Sms, contentDescription = "SMS", tint = JarvisCyan)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    SectionCard(title = if (isHi) "SMS ड्राफ़्ट (पुष्टि के बाद भेजें)" else "Prepare SMS Draft (Confirmed)") {
                        Text(
                            text = if (isHi) {
                                "JARVIS चुपचाप SMS नहीं भेजता और न ही अन्य ऐप्स के निजी संदेश पढ़ता है। पुष्टि के बाद आपका SMS ऐप खुलेगा।"
                            } else {
                                "JARVIS never sends SMS silently or reads private messages from other apps. Review before opening your SMS app."
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        OutlinedTextField(
                            value = uiState.smsRecipientNumber,
                            onValueChange = { onUpdateSms(null, it, null) },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            label = { Text(if (isHi) "प्राप्तकर्ता नंबर" else "Recipient number") },
                            shape = RoundedCornerShape(12.dp)
                        )
                        OutlinedTextField(
                            value = uiState.smsBodyDraft,
                            onValueChange = { onUpdateSms(null, null, it) },
                            modifier = Modifier.fillMaxWidth(),
                            minLines = 2,
                            label = { Text(if (isHi) "संदेश" else "Message text") },
                            shape = RoundedCornerShape(12.dp)
                        )
                        Button(
                            onClick = onRequestSmsConfirm,
                            enabled = uiState.smsRecipientNumber.isNotBlank() && uiState.smsBodyDraft.isNotBlank(),
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Default.Sms, null, Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (isHi) "समीक्षा और पुष्टि करें" else "Review & Confirm SMS")
                        }
                    }
                }

                item {
                    SectionCard(title = if (isHi) "Android Sharesheet से साझा करें" else "Share via Android Sharesheet") {
                        OutlinedTextField(
                            value = shareDraft,
                            onValueChange = { shareDraft = it },
                            modifier = Modifier.fillMaxWidth(),
                            placeholder = { Text(if (isHi) "साझा करने के लिए टेक्स्ट लिखें..." else "Text to share with any app...") },
                            shape = RoundedCornerShape(12.dp)
                        )
                        OutlinedButton(
                            onClick = { onShareText(shareDraft) },
                            enabled = shareDraft.isNotBlank(),
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Default.Share, null, Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (isHi) "शेयर करें" else "Open Sharesheet")
                        }
                    }
                }
            }

            // 3: Phone Automation (Alarm, Timer, Calendar, Navigation)
            3 -> {
                item {
                    SectionCard(title = if (isHi) "अलार्म और टाइमर" else "Alarms & Timers") {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = alarmHour,
                                onValueChange = { alarmHour = it.filter(Char::isDigit).take(2) },
                                label = { Text("HH (0-23)") },
                                modifier = Modifier.weight(1f),
                                singleLine = true
                            )
                            OutlinedTextField(
                                value = alarmMin,
                                onValueChange = { alarmMin = it.filter(Char::isDigit).take(2) },
                                label = { Text("MM (0-59)") },
                                modifier = Modifier.weight(1f),
                                singleLine = true
                            )
                        }
                        Button(
                            onClick = {
                                val h = alarmHour.toIntOrNull()?.coerceIn(0, 23) ?: 7
                                val m = alarmMin.toIntOrNull()?.coerceIn(0, 59) ?: 0
                                onRunQuickAutomation("alarm", "JARVIS Alarm", h, m, 0)
                            },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Default.Alarm, null, Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (isHi) "अलार्म सेट करें" else "Set Alarm")
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedTextField(
                                value = timerMinutes,
                                onValueChange = { timerMinutes = it.filter(Char::isDigit).take(3) },
                                label = { Text(if (isHi) "मिनट" else "Minutes") },
                                modifier = Modifier.weight(1f),
                                singleLine = true
                            )
                            OutlinedButton(
                                onClick = {
                                    val mins = (timerMinutes.toIntOrNull() ?: 5).coerceIn(1, 720)
                                    onRunQuickAutomation("timer", "JARVIS Timer", 0, 0, mins * 60)
                                },
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Icon(Icons.Default.Timer, null, Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(if (isHi) "टाइमर" else "Start Timer")
                            }
                        }
                    }
                }

                item {
                    SectionCard(title = if (isHi) "कैलेंडर इवेंट" else "Calendar Event") {
                        OutlinedTextField(
                            value = eventTitle,
                            onValueChange = { eventTitle = it },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            placeholder = { Text(if (isHi) "मीटिंग या रिमाइंडर का नाम" else "Event title") }
                        )
                        Button(
                            onClick = { onRunQuickAutomation("calendar", eventTitle, 0, 0, 0) },
                            enabled = eventTitle.isNotBlank(),
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Default.CalendarMonth, null, Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (isHi) "कैलेंडर में जोड़ें" else "Create Calendar Event")
                        }
                    }
                }

                item {
                    SectionCard(title = if (isHi) "नेविगेशन (Google Maps)" else "Navigation (Google Maps)") {
                        OutlinedTextField(
                            value = navDestination,
                            onValueChange = { navDestination = it },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            placeholder = { Text(if (isHi) "गंतव्य लिखें (उदा. New Delhi Station)" else "Destination address or place") }
                        )
                        Button(
                            onClick = { onRunQuickAutomation("navigation", navDestination, 0, 0, 0) },
                            enabled = navDestination.isNotBlank(),
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Default.Navigation, null, Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (isHi) "रास्ता खोलें" else "Open Navigation")
                        }
                    }
                }
            }

            // 4: Live Device Status & Official Settings Intents
            4 -> {
                item {
                    val ds = uiState.deviceStatus
                    SectionCard(title = if (isHi) "लाइव डिवाइस स्थिति" else "Live Device Status") {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(
                                    if (ds.isCharging) Icons.Default.BatteryChargingFull else Icons.Default.BatteryStd,
                                    null,
                                    tint = JarvisSuccess
                                )
                                Text(
                                    if (ds.batteryPercent >= 0) "${ds.batteryPercent}% · ${ds.chargeSource}" else "Battery unavailable",
                                    fontWeight = FontWeight.Medium
                                )
                            }
                            IconButton(onClick = onRefreshDeviceStatus) {
                                Icon(Icons.Default.Refresh, contentDescription = "Refresh status")
                            }
                        }
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(
                                if (ds.isOnline) Icons.Default.Wifi else Icons.Default.WifiOff,
                                null,
                                tint = if (ds.isOnline) JarvisCyan else JarvisWarning
                            )
                            Text(
                                "${ds.networkType}${if (ds.isMeteredNetwork && ds.isOnline) " (Metered)" else ""}",
                                fontWeight = FontWeight.Medium
                            )
                        }
                        if (ds.androidVersionLabel.isNotBlank()) {
                            Text(ds.androidVersionLabel, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }

                item {
                    SectionCard(title = if (isHi) "सिस्टम सेटिंग्स खोलें" else "Open System Settings") {
                        Text(
                            text = if (isHi) {
                                "Android सुरक्षा नियमों के कारण JARVIS बिना अनुमति Wi-Fi, Bluetooth या लोकेशन चुपचाप नहीं बदलता — नीचे से आधिकारिक सेटिंग्स पेज खुलता है।"
                            } else {
                                "Per Android security policies, JARVIS never silently toggles restricted hardware switches. Buttons below open the official Android settings screen."
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            QuickActionBtn(Icons.Default.Wifi, "Wi-Fi") { onLaunchUtility("wifi") }
                            QuickActionBtn(Icons.Default.Bluetooth, "Bluetooth") { onLaunchUtility("bluetooth") }
                            QuickActionBtn(Icons.Default.LocationOn, if (isHi) "लोकेशन" else "Location") { onLaunchUtility("location") }
                            QuickActionBtn(Icons.Default.Brightness6, if (isHi) "डिस्प्ले" else "Display") { onLaunchUtility("display") }
                            QuickActionBtn(Icons.Default.AccessibilityNew, "Accessibility") { onLaunchUtility("accessibility") }
                            QuickActionBtn(Icons.Default.Settings, if (isHi) "सभी सेटिंग्स" else "All Settings") { onLaunchUtility("settings") }
                        }
                    }
                }
            }
        }

        item { Spacer(Modifier.height(16.dp)) }
    }
}

@Composable
private fun SectionCard(
    title: String,
    content: @Composable () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            content()
        }
    }
}

@Composable
private fun QuickActionBtn(
    icon: ImageVector,
    label: String,
    onClick: () -> Unit
) {
    OutlinedButton(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp)
    ) {
        Icon(icon, contentDescription = null, tint = JarvisCyan, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(6.dp))
        Text(label, style = MaterialTheme.typography.labelMedium)
    }
}

@Composable
private fun ToolShortcutCard(
    icon: ImageVector,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        onClick = onClick,
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            Icon(icon, contentDescription = null, tint = JarvisCyan, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text(label, style = MaterialTheme.typography.labelMedium, maxLines = 1)
        }
    }
}
