package com.jarvisai.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.PhoneAndroid
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.jarvisai.app.data.model.ActivityLogStatus
import com.jarvisai.app.data.model.PendingConfirmation
import com.jarvisai.app.data.model.SupportedLanguages
import com.jarvisai.app.ui.components.ActionConfirmationDialog
import com.jarvisai.app.ui.components.EmergencyStopButton
import com.jarvisai.app.ui.screens.ActivityLogScreen
import com.jarvisai.app.ui.screens.AuthScreen
import com.jarvisai.app.ui.screens.ChatScreen
import com.jarvisai.app.ui.screens.DashboardScreen
import com.jarvisai.app.ui.screens.FileManagerScreen
import com.jarvisai.app.ui.screens.PhoneControlScreen
import com.jarvisai.app.ui.screens.ScreenAssistantScreen
import com.jarvisai.app.ui.screens.SettingsScreen
import com.jarvisai.app.ui.screens.VoiceAssistantScreen
import com.jarvisai.app.ui.theme.JarvisCyan
import com.jarvisai.app.ui.theme.JarvisTheme
import com.jarvisai.app.viewmodel.JarvisViewModel

private data class NavTab(
    val route: String,
    val labelEn: String,
    val labelHi: String,
    val icon: ImageVector
)

private val TABS = listOf(
    NavTab("dashboard", "Home", "होम", Icons.Default.Home),
    NavTab("control", "Control", "कंट्रोल", Icons.Default.PhoneAndroid),
    NavTab("voice", "Voice", "वॉइस", Icons.Default.Mic),
    NavTab("chat", "Chat", "चैट", Icons.Default.ChatBubbleOutline),
    NavTab("settings", "Settings", "सेटिंग्स", Icons.Default.Settings)
)

@Composable
fun JarvisAppRoot(
    activity: FragmentActivity,
    viewModel: JarvisViewModel
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val lang = SupportedLanguages.byCode(uiState.preferences.languageCode)
    val layoutDir = if (lang.isRtl) LayoutDirection.Rtl else LayoutDirection.Ltr

    JarvisTheme(darkTheme = uiState.preferences.darkTheme) {
        CompositionLocalProvider(LocalLayoutDirection provides layoutDir) {
            if (!uiState.isInitialized) {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator(color = JarvisCyan)
                }
                return@CompositionLocalProvider
            }

            if (!uiState.preferences.guestSessionActive) {
                AuthScreen(
                    languageCode = uiState.preferences.languageCode,
                    onLanguageSelected = { code ->
                        viewModel.updatePreferences { it.copy(languageCode = code) }
                    },
                    onContinueGuest = { name -> viewModel.enterLocalGuestMode(name) }
                )
                return@CompositionLocalProvider
            }

            val navController = rememberNavController()
            val backStack by navController.currentBackStackEntryAsState()
            val currentRoute = backStack?.destination?.route ?: "dashboard"

            // Handle wake-up tile / voice command navigation events
            LaunchedEffect(uiState.pendingNavigationRoute) {
                val target = uiState.pendingNavigationRoute ?: return@LaunchedEffect
                navController.navigate(target) {
                    launchSingleTop = true
                }
                viewModel.consumePendingNavigation()
            }

            Scaffold(
                containerColor = MaterialTheme.colorScheme.background,
                topBar = {
                    Surface(
                        color = MaterialTheme.colorScheme.surface,
                        tonalElevation = 1.dp
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .statusBarsPadding()
                                .padding(horizontal = 16.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = when (currentRoute) {
                                    "control" -> if (uiState.isHindi) "JARVIS · फ़ोन कंट्रोल" else "JARVIS · Phone Control"
                                    "voice" -> if (uiState.isHindi) "JARVIS · लाइव वॉइस" else "JARVIS · Live Voice"
                                    "chat" -> if (uiState.isHindi) "JARVIS · AI चैट" else "JARVIS · AI Chat"
                                    "files" -> if (uiState.isHindi) "JARVIS · फ़ाइलें" else "JARVIS · Files"
                                    "screen" -> if (uiState.isHindi) "JARVIS · स्क्रीन AI" else "JARVIS · Screen AI"
                                    "logs" -> if (uiState.isHindi) "JARVIS · लॉग" else "JARVIS · Activity Log"
                                    "settings" -> if (uiState.isHindi) "JARVIS · सेटिंग्स" else "JARVIS · Settings"
                                    else -> "JARVIS AI"
                                },
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurface
                            )

                            // Always-visible Master Emergency STOP button
                            EmergencyStopButton(
                                isHindi = uiState.isHindi,
                                onStop = { viewModel.emergencyStopAll() }
                            )
                        }
                    }
                },
                bottomBar = {
                    NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                        TABS.forEach { tab ->
                            val selected = currentRoute == tab.route ||
                                (tab.route == "control" && currentRoute in setOf("files", "screen", "logs"))
                            NavigationBarItem(
                                selected = selected,
                                onClick = {
                                    if (currentRoute != tab.route) {
                                        navController.navigate(tab.route) {
                                            popUpTo("dashboard") { saveState = true }
                                            launchSingleTop = true
                                            restoreState = true
                                        }
                                    }
                                },
                                icon = { Icon(tab.icon, contentDescription = tab.labelEn) },
                                label = {
                                    Text(
                                        if (uiState.isHindi) tab.labelHi else tab.labelEn,
                                        maxLines = 1
                                    )
                                },
                                colors = NavigationBarItemDefaults.colors(
                                    selectedIconColor = JarvisCyan,
                                    selectedTextColor = JarvisCyan
                                )
                            )
                        }
                    }
                }
            ) { innerPadding ->
                NavHost(
                    navController = navController,
                    startDestination = "dashboard",
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                ) {
                    composable("dashboard") {
                        DashboardScreen(
                            uiState = uiState,
                            onOpenVoice = { navController.navigate("voice") { launchSingleTop = true } },
                            onOpenChat = { navController.navigate("chat") { launchSingleTop = true } },
                            onOpenControl = { navController.navigate("control") { launchSingleTop = true } },
                            onOpenFiles = { navController.navigate("files") { launchSingleTop = true } },
                            onOpenScreenAssistant = { navController.navigate("screen") { launchSingleTop = true } },
                            onOpenConversation = { id ->
                                viewModel.selectConversation(id)
                                navController.navigate("chat") { launchSingleTop = true }
                            },
                            onOpenSettings = { navController.navigate("settings") { launchSingleTop = true } },
                            onRefreshStatus = {
                                viewModel.refreshServerStatus()
                                viewModel.refreshDeviceStatus()
                            }
                        )
                    }

                    composable("control") {
                        PhoneControlScreen(
                            uiState = uiState,
                            onCommandDraftChange = { viewModel.updateCommandDraft(it) },
                            onSubmitCommand = { viewModel.submitPhoneCommand(it) },
                            onStartDictation = { viewModel.startCommandDictation() },
                            onStopDictation = { viewModel.stopCommandDictation() },
                            onEmergencyStop = { viewModel.emergencyStopAll() },
                            onDismissBanner = { viewModel.dismissFeedbackBanner() },
                            onLaunchUtility = { viewModel.launchQuickUtility(it) },
                            onAppSearchChange = { viewModel.updateAppSearchQuery(it) },
                            onLaunchApp = { viewModel.launchInstalledApp(it) },
                            onRefreshApps = { viewModel.refreshInstalledApps() },
                            onRefreshDeviceStatus = { viewModel.refreshDeviceStatus() },
                            onSearchContacts = { viewModel.searchContacts(it) },
                            onOpenDialer = { viewModel.openDialerWith(it) },
                            onRequestCall = { name, num -> viewModel.requestCallConfirmation(name, num) },
                            onUpdateSms = { name, num, body -> viewModel.updateSmsDraft(name, num, body) },
                            onRequestSmsConfirm = { viewModel.requestSmsConfirmation() },
                            onShareText = { viewModel.shareText(it) },
                            onRunQuickAutomation = { kind, arg, h, m, sec ->
                                viewModel.runQuickAutomation(kind, arg, h, m, sec)
                            },
                            onReplayPlan = {
                                uiState.lastIntentPlan?.let { viewModel.startPlannedAutomation(it) }
                            },
                            onOpenFiles = { navController.navigate("files") { launchSingleTop = true } },
                            onOpenScreenAssistant = { navController.navigate("screen") { launchSingleTop = true } },
                            onOpenActivityLog = { navController.navigate("logs") { launchSingleTop = true } },
                            onOpenLiveVoice = { navController.navigate("voice") { launchSingleTop = true } }
                        )
                    }

                    composable("files") {
                        FileManagerScreen(
                            uiState = uiState,
                            onBack = { navController.popBackStack() },
                            onFolderPicked = { uri, flags -> viewModel.onSafFolderPicked(uri, flags) },
                            onSingleFilePicked = { uri -> viewModel.openSinglePickedDocument(uri) },
                            onReload = { viewModel.reloadCurrentSafFolder() },
                            onSearch = { viewModel.searchSafFiles(it) },
                            onOpenItem = { viewModel.openSafItem(it) },
                            onCreateFolder = { viewModel.createSafSubfolder(it) },
                            onRequestRename = { item, name -> viewModel.requestRenameFile(item, name) },
                            onBeginCopyOrMove = { item, isMove -> viewModel.beginFileCopyOrMove(item, isMove) },
                            onCancelCopyOrMove = { viewModel.cancelFileCopyOrMoveSelection() },
                            onRequestDelete = { viewModel.requestDeleteFile(it) }
                        )
                    }

                    composable("screen") {
                        ScreenAssistantScreen(
                            uiState = uiState,
                            onBack = { navController.popBackStack() },
                            onQuestionChange = { viewModel.updateScreenQuestion(it) },
                            onConsentGranted = { code, data -> viewModel.startConsentedScreenCapture(code, data) },
                            onConsentDenied = { viewModel.onScreenCaptureDenied() },
                            onClearResult = { viewModel.clearScreenResult() }
                        )
                    }

                    composable("logs") {
                        ActivityLogScreen(
                            uiState = uiState,
                            onBack = { navController.popBackStack() },
                            onClearLogs = { viewModel.clearActivityLogs() }
                        )
                    }

                    composable("voice") {
                        VoiceAssistantScreen(
                            uiState = uiState,
                            onStartVoice = { viewModel.startVoiceSession() },
                            onStopVoice = { viewModel.stopVoiceSession() },
                            onToggleMute = { viewModel.toggleMicMute() },
                            onToggleSpeaker = { viewModel.toggleSpeakerMute() },
                            onInterrupt = { viewModel.interruptAssistantSpeech() },
                            onVoicePresetChanged = { preset ->
                                viewModel.updatePreferences { it.copy(voiceName = preset) }
                            }
                        )
                    }

                    composable("chat") {
                        ChatScreen(
                            uiState = uiState,
                            onDraftChange = { viewModel.updateChatDraft(it) },
                            onSend = { viewModel.sendChatMessage() },
                            onStop = { viewModel.stopStreamingReply() },
                            onNewChat = { viewModel.startNewConversation() },
                            onSelectConversation = { viewModel.selectConversation(it) },
                            onDeleteConversation = { viewModel.deleteConversation(it) },
                            onOpenVoice = { navController.navigate("voice") { launchSingleTop = true } }
                        )
                    }

                    composable("settings") {
                        SettingsScreen(
                            uiState = uiState,
                            onUpdatePreferences = { viewModel.updatePreferences(it) },
                            onOpenAccessibilitySettings = { viewModel.launchQuickUtility("accessibility") },
                            onOpenActivityLog = { navController.navigate("logs") { launchSingleTop = true } },
                            onClearHistory = { viewModel.clearAllConversations() },
                            onClearActivityLogs = { viewModel.clearActivityLogs() },
                            onSignOut = { viewModel.signOut() }
                        )
                    }
                }
            }

            // Global confirmation & biometric verification modal for sensitive phone operations
            uiState.pendingConfirmation?.let { pending ->
                val isMultiStep = pending is PendingConfirmation.AutomationStep && pending.totalSteps > 1
                ActionConfirmationDialog(
                    pending = pending,
                    isHindi = uiState.isHindi,
                    biometricEnabled = uiState.preferences.requireBiometricForSensitive,
                    activity = activity,
                    onConfirmed = { viewModel.confirmPendingAction() },
                    onSkipStep = if (isMultiStep) {
                        { viewModel.cancelPendingAction(cancelEntireQueue = false) }
                    } else null,
                    onCancelAll = { viewModel.cancelPendingAction(cancelEntireQueue = true) },
                    onAuthFailed = { err ->
                        viewModel.recordLog("Security", "Biometric check failed", err, ActivityLogStatus.BLOCKED)
                        viewModel.cancelPendingAction(cancelEntireQueue = true)
                    }
                )
            }
        }
    }
}
