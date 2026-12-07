package com.jarvisai.app.viewmodel

import android.app.Application
import android.content.Intent
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.jarvisai.app.audio.JarvisAudioEngine
import com.jarvisai.app.control.AppControlService
import com.jarvisai.app.control.AutomationService
import com.jarvisai.app.control.ContactCallService
import com.jarvisai.app.control.DeviceSettingsService
import com.jarvisai.app.control.JarvisNavigationAccessibilityService
import com.jarvisai.app.control.MessageControlService
import com.jarvisai.app.control.SafFileManagerService
import com.jarvisai.app.control.ScreenCaptureEvent
import com.jarvisai.app.control.ScreenCaptureService
import com.jarvisai.app.control.SpeechCommandHelper
import com.jarvisai.app.data.local.JarvisLocalStore
import com.jarvisai.app.data.model.ActionResult
import com.jarvisai.app.data.model.ActivityLogEntry
import com.jarvisai.app.data.model.ActivityLogStatus
import com.jarvisai.app.data.model.ChatMessage
import com.jarvisai.app.data.model.ContactEntry
import com.jarvisai.app.data.model.Conversation
import com.jarvisai.app.data.model.DeviceStatusSnapshot
import com.jarvisai.app.data.model.InstalledAppInfo
import com.jarvisai.app.data.model.LiveTranscriptLine
import com.jarvisai.app.data.model.MessageRole
import com.jarvisai.app.data.model.PendingConfirmation
import com.jarvisai.app.data.model.PhoneActionStepDto
import com.jarvisai.app.data.model.PhoneIntentPlanDto
import com.jarvisai.app.data.model.SafFileItem
import com.jarvisai.app.data.model.ServerStatusDto
import com.jarvisai.app.data.model.SupportedLanguages
import com.jarvisai.app.data.model.SupportedVoices
import com.jarvisai.app.data.model.UserPreferences
import com.jarvisai.app.data.model.VoiceConnectionState
import com.jarvisai.app.data.remote.GeminiLiveSocketClient
import com.jarvisai.app.data.remote.JarvisApiClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID

data class JarvisUiState(
    val isInitialized: Boolean = false,
    val preferences: UserPreferences = UserPreferences(),
    val conversations: List<Conversation> = emptyList(),
    val activeConversationId: String? = null,
    val chatDraft: String = "",
    val isStreamingReply: Boolean = false,
    val serverStatus: ServerStatusDto? = null,
    val statusError: String? = null,
    // Gemini Live voice state
    val voiceState: VoiceConnectionState = VoiceConnectionState.IDLE,
    val isMicMuted: Boolean = false,
    val isSpeakerMuted: Boolean = false,
    val micLevel: Float = 0f,
    val voiceError: String? = null,
    val liveTranscript: List<LiveTranscriptLine> = emptyList(),
    val liveUserDraft: String = "",
    val liveAiDraft: String = "",
    // Phone Control Hub state
    val wakeToControlRequested: Boolean = false,
    val commandDraft: String = "",
    val isDictatingCommand: Boolean = false,
    val isPlanningIntent: Boolean = false,
    val lastIntentPlan: PhoneIntentPlanDto? = null,
    val lastFeedbackBanner: String? = null,
    val lastFeedbackIsError: Boolean = false,
    val installedApps: List<InstalledAppInfo> = emptyList(),
    val appSearchQuery: String = "",
    val contacts: List<ContactEntry> = emptyList(),
    val contactSearchQuery: String = "",
    val contactsError: String? = null,
    val smsRecipientName: String = "",
    val smsRecipientNumber: String = "",
    val smsBodyDraft: String = "",
    val deviceStatus: DeviceStatusSnapshot = DeviceStatusSnapshot(),
    // Multi-step automation queue
    val queuedSteps: List<PhoneActionStepDto> = emptyList(),
    val currentStepIndex: Int = 0,
    val pendingConfirmation: PendingConfirmation? = null,
    // SAF File Manager state
    val safFolderUri: String? = null,
    val safFolderName: String = "",
    val safFiles: List<SafFileItem> = emptyList(),
    val safSearchQuery: String = "",
    val isLoadingFiles: Boolean = false,
    val filesError: String? = null,
    val pendingFileTransferSource: SafFileItem? = null,
    val pendingFileTransferIsMove: Boolean = false,
    // Screen Assistant state
    val screenQuestion: String = "",
    val isCapturingScreen: Boolean = false,
    val isAnalyzingScreen: Boolean = false,
    val screenExplanation: String? = null,
    val screenPrivacyNotice: String? = null,
    val screenError: String? = null,
    val pendingNavigationRoute: String? = null,
    // Activity History (reviewable & clearable)
    val activityLogs: List<ActivityLogEntry> = emptyList()
) {
    val activeConversation: Conversation?
        get() = conversations.firstOrNull { it.id == activeConversationId }

    val isHindi: Boolean
        get() = preferences.languageCode == "hi"

    val filteredApps: List<InstalledAppInfo>
        get() {
            val q = appSearchQuery.trim().lowercase()
            if (q.isEmpty()) return installedApps
            return installedApps.filter {
                it.label.lowercase().contains(q) || it.packageName.lowercase().contains(q)
            }
        }
}

class JarvisViewModel(application: Application) : AndroidViewModel(application) {

    private val appContext = application.applicationContext
    private val localStore = JarvisLocalStore(appContext)
    private val apiClient = JarvisApiClient()
    private val liveSocket = GeminiLiveSocketClient()
    private val audioEngine = JarvisAudioEngine()

    // Modular Android phone-control services
    val appControl = AppControlService(appContext)
    val contactCall = ContactCallService(appContext)
    val messageControl = MessageControlService(appContext)
    val deviceSettings = DeviceSettingsService(appContext)
    val fileManager = SafFileManagerService(appContext)
    val automation = AutomationService(appContext)
    private val speechHelper = SpeechCommandHelper(appContext)

    private val _uiState = MutableStateFlow(JarvisUiState())
    val uiState: StateFlow<JarvisUiState> = _uiState.asStateFlow()

    private val userTranscriptBuffer = StringBuilder()
    private val aiTranscriptBuffer = StringBuilder()

    init {
        viewModelScope.launch {
            val prefs = localStore.loadPreferences()
            val convos = if (prefs.saveLocalHistory) localStore.loadConversations() else emptyList()
            val logs = localStore.loadActivityLogs()
            val apps = withContext(Dispatchers.IO) { appControl.listInstalledLauncherApps() }
            val status = deviceSettings.readDeviceStatus(contactCall.getAuthorizedCallStatus())

            _uiState.update {
                it.copy(
                    isInitialized = true,
                    preferences = prefs,
                    conversations = convos,
                    activityLogs = logs,
                    installedApps = apps,
                    deviceStatus = status,
                    safFolderUri = prefs.savedSafFolderUri,
                    safFolderName = prefs.savedSafFolderUri?.let { uriStr ->
                        runCatching { fileManager.getFolderDisplayName(Uri.parse(uriStr)) }.getOrDefault("")
                    }.orEmpty()
                )
            }

            prefs.savedSafFolderUri?.let { loadSafFolder(Uri.parse(it)) }
            refreshServerStatus()
        }

        // Collect single-frame Screen Assistant MediaProjection results
        viewModelScope.launch {
            ScreenCaptureService.events.collect { event ->
                when (event) {
                    is ScreenCaptureEvent.Captured -> {
                        _uiState.update { it.copy(isCapturingScreen = false, isAnalyzingScreen = true, screenError = null) }
                        recordLog(
                            category = "Screen",
                            title = "Captured 1 consented frame",
                            detail = "${event.width}x${event.height} JPEG (${event.byteSize / 1024} KB). Projection stopped immediately.",
                            status = ActivityLogStatus.EXECUTED
                        )
                        analyzeCapturedScreenshot(event.jpegBase64, "image/jpeg")
                    }
                    is ScreenCaptureEvent.Failed -> {
                        _uiState.update {
                            it.copy(isCapturingScreen = false, isAnalyzingScreen = false, screenError = event.message)
                        }
                        recordLog("Screen", "Screen capture failed", event.message, ActivityLogStatus.ERROR)
                    }
                    ScreenCaptureEvent.Cancelled -> {
                        _uiState.update {
                            it.copy(
                                isCapturingScreen = false,
                                isAnalyzingScreen = false,
                                screenError = if (it.isHindi) "स्क्रीन कैप्चर रद्द किया गया।" else "Screen capture cancelled."
                            )
                        }
                        recordLog("Screen", "Screen capture cancelled", "Stopped by user or system.", ActivityLogStatus.CANCELLED)
                    }
                }
            }
        }
    }

    // --- Master Emergency STOP ---

    /**
     * Immediately halts all ongoing voice streams, speech dictation/TTS, AI network calls,
     * pending confirmations, multi-step automation queues, and MediaProjection capture.
     */
    fun emergencyStopAll() {
        apiClient.cancelActiveStream()
        speechHelper.stopAll()
        ScreenCaptureService.emergencyStop(appContext)
        stopVoiceSession(keepTranscript = true)

        val isHi = _uiState.value.isHindi
        val banner = if (isHi) {
            "आपातकालीन STOP: सभी सक्रिय और लंबित क्रियाएं तुरंत रोक दी गई हैं।"
        } else {
            "Emergency STOP: All active and pending actions were halted immediately."
        }

        _uiState.update {
            it.copy(
                isStreamingReply = false,
                isDictatingCommand = false,
                isPlanningIntent = false,
                isCapturingScreen = false,
                isAnalyzingScreen = false,
                queuedSteps = emptyList(),
                currentStepIndex = 0,
                pendingConfirmation = null,
                pendingFileTransferSource = null,
                lastFeedbackBanner = banner,
                lastFeedbackIsError = false
            )
        }
        recordLog("Security", "Master Emergency STOP", banner, ActivityLogStatus.STOPPED)
    }

    fun requestWakeToControlHub() {
        _uiState.update { it.copy(wakeToControlRequested = true, pendingNavigationRoute = "control") }
    }

    fun consumePendingNavigation() {
        _uiState.update { it.copy(pendingNavigationRoute = null, wakeToControlRequested = false) }
    }

    fun dismissFeedbackBanner() {
        _uiState.update { it.copy(lastFeedbackBanner = null) }
    }

    // --- Status & Preferences ---

    fun refreshServerStatus() {
        viewModelScope.launch {
            val result = apiClient.fetchStatus()
            _uiState.update { state ->
                result.fold(
                    onSuccess = { dto -> state.copy(serverStatus = dto, statusError = null) },
                    onFailure = { err -> state.copy(serverStatus = null, statusError = err.message) }
                )
            }
        }
    }

    fun refreshDeviceStatus() {
        val snapshot = deviceSettings.readDeviceStatus(contactCall.getAuthorizedCallStatus())
        _uiState.update { it.copy(deviceStatus = snapshot) }
    }

    fun refreshInstalledApps() {
        viewModelScope.launch(Dispatchers.IO) {
            val apps = appControl.listInstalledLauncherApps()
            _uiState.update { it.copy(installedApps = apps) }
        }
    }

    fun enterLocalGuestMode(optionalName: String? = null) {
        updatePreferences { prefs ->
            prefs.copy(
                displayName = optionalName?.trim()?.take(60)?.ifBlank { prefs.displayName } ?: prefs.displayName,
                guestSessionActive = true
            )
        }
        recordLog("Auth", "Entered local guest mode", "Local device session active.", ActivityLogStatus.EXECUTED)
    }

    fun signOut() {
        emergencyStopAll()
        updatePreferences { it.copy(guestSessionActive = false) }
    }

    fun updatePreferences(transform: (UserPreferences) -> UserPreferences) {
        val updated = transform(_uiState.value.preferences)
        _uiState.update { it.copy(preferences = updated) }
        viewModelScope.launch {
            localStore.savePreferences(updated)
            if (!updated.saveLocalHistory) {
                localStore.clearConversations()
            } else {
                localStore.saveConversations(_uiState.value.conversations, true)
            }
        }
    }

    // --- Activity Log ---

    fun recordLog(category: String, title: String, detail: String, status: ActivityLogStatus) {
        val entry = ActivityLogEntry(
            id = UUID.randomUUID().toString(),
            timestampMs = System.currentTimeMillis(),
            category = category,
            title = title.take(120),
            detail = detail.take(360),
            status = status
        )
        _uiState.update { state ->
            state.copy(activityLogs = (listOf(entry) + state.activityLogs).take(150))
        }
        val latest = _uiState.value.activityLogs
        viewModelScope.launch { localStore.saveActivityLogs(latest) }
    }

    fun clearActivityLogs() {
        _uiState.update { it.copy(activityLogs = emptyList()) }
        viewModelScope.launch { localStore.clearActivityLogs() }
    }

    // --- Voice Command Dictation & Gemini Intent Understanding ---

    fun updateCommandDraft(text: String) {
        _uiState.update { it.copy(commandDraft = text.take(2000)) }
    }

    fun startCommandDictation() {
        speechHelper.stopAll()
        _uiState.update { it.copy(isDictatingCommand = true, lastFeedbackBanner = null) }
        speechHelper.startListening(
            languageCode = _uiState.value.preferences.languageCode,
            onPartial = { partial ->
                _uiState.update { it.copy(commandDraft = partial) }
            },
            onResult = { finalText ->
                _uiState.update { it.copy(isDictatingCommand = false, commandDraft = finalText) }
                submitPhoneCommand(finalText)
            },
            onError = { err ->
                _uiState.update {
                    it.copy(isDictatingCommand = false, lastFeedbackBanner = err, lastFeedbackIsError = true)
                }
            }
        )
    }

    fun stopCommandDictation() {
        speechHelper.stopAll()
        _uiState.update { it.copy(isDictatingCommand = false) }
    }

    fun submitPhoneCommand(overrideText: String? = null) {
        val state = _uiState.value
        val command = (overrideText ?: state.commandDraft).trim()
        if (command.isEmpty() || state.isPlanningIntent) return

        // Instant local STOP command interception before even calling network
        if (Regex("^(stop|cancel|abort|halt|रुको|रुक जाओ|बंद करो|कैंसल|रोको|बस करो)[!।.\\s]*$", RegexOption.IGNORE_CASE)
                .matches(command)
        ) {
            emergencyStopAll()
            _uiState.update { it.copy(commandDraft = "") }
            return
        }

        _uiState.update {
            it.copy(
                isPlanningIntent = true,
                lastFeedbackBanner = null,
                lastFeedbackIsError = false,
                commandDraft = ""
            )
        }

        viewModelScope.launch {
            val appHints = _uiState.value.installedApps.take(100).map { it.label }
            val result = apiClient.planPhoneIntent(
                command = command,
                languageCode = _uiState.value.preferences.languageCode,
                availableApps = appHints
            )

            result.fold(
                onSuccess = { plan ->
                    _uiState.update { it.copy(isPlanningIntent = false, lastIntentPlan = plan) }
                    if (plan.spokenReply.isNotBlank() && _uiState.value.preferences.speakCommandReplies) {
                        speechHelper.speak(plan.spokenReply, _uiState.value.preferences.languageCode)
                    }
                    if (plan.isStopCommand) {
                        emergencyStopAll()
                        return@fold
                    }

                    recordLog(
                        category = "Command",
                        title = command.take(80),
                        detail = plan.summary.ifBlank { plan.spokenReply },
                        status = if (plan.steps.any { it.requiresConfirmation } || plan.steps.size > 1) {
                            ActivityLogStatus.AWAITING_CONFIRMATION
                        } else ActivityLogStatus.EXECUTED
                    )

                    if (plan.steps.isEmpty()) {
                        showFeedback(plan.spokenReply.ifBlank { "No phone action mapped." }, isError = false)
                    } else if (plan.steps.size == 1 && !plan.steps.first().requiresConfirmation) {
                        executeSingleStep(plan.steps.first())
                    } else {
                        // Queue multi-step plan or sensitive single step for explicit user approval
                        _uiState.update {
                            it.copy(
                                queuedSteps = plan.steps,
                                currentStepIndex = 0,
                                lastFeedbackBanner = plan.spokenReply.ifBlank { plan.summary },
                                lastFeedbackIsError = false
                            )
                        }
                        promptNextQueuedStep()
                    }
                },
                onFailure = { err ->
                    val msg = err.message ?: "Unable to understand command right now."
                    _uiState.update {
                        it.copy(isPlanningIntent = false, lastFeedbackBanner = msg, lastFeedbackIsError = true)
                    }
                    recordLog("Command", command.take(80), msg, ActivityLogStatus.ERROR)
                }
            )
        }
    }

    fun startPlannedAutomation(plan: PhoneIntentPlanDto) {
        if (plan.steps.isEmpty()) return
        _uiState.update { it.copy(queuedSteps = plan.steps, currentStepIndex = 0) }
        promptNextQueuedStep()
    }

    private fun promptNextQueuedStep() {
        val state = _uiState.value
        if (state.currentStepIndex >= state.queuedSteps.size) {
            _uiState.update { it.copy(queuedSteps = emptyList(), currentStepIndex = 0, pendingConfirmation = null) }
            return
        }
        val step = state.queuedSteps[state.currentStepIndex]
        if (step.actionType == "CHAT_REPLY" || step.actionType == "UNSUPPORTED") {
            executeSingleStep(step)
            advanceQueue()
            return
        }
        // Always require explicit approval for multi-step items or flagged sensitive actions
        val needsPrompt = step.requiresConfirmation ||
            state.queuedSteps.size > 1 ||
            step.actionType in setOf("PLACE_CALL", "PREPARE_SMS", "SCREEN_EXPLAIN")
        if (needsPrompt) {
            _uiState.update {
                it.copy(
                    pendingConfirmation = PendingConfirmation.AutomationStep(
                        step = step,
                        stepIndex = state.currentStepIndex,
                        totalSteps = state.queuedSteps.size
                    )
                )
            }
        } else {
            executeSingleStep(step)
            advanceQueue()
        }
    }

    private fun advanceQueue() {
        val nextIdx = _uiState.value.currentStepIndex + 1
        if (nextIdx >= _uiState.value.queuedSteps.size) {
            _uiState.update { it.copy(queuedSteps = emptyList(), currentStepIndex = 0, pendingConfirmation = null) }
        } else {
            _uiState.update { it.copy(currentStepIndex = nextIdx, pendingConfirmation = null) }
            promptNextQueuedStep()
        }
    }

    private fun executeSingleStep(step: PhoneActionStepDto) {
        val result: ActionResult = when (step.actionType) {
            "STOP_ALL" -> {
                emergencyStopAll()
                return
            }
            "OPEN_APP" -> appControl.launchAppByName(step.appName.ifBlank { step.query })
            "SEARCH_APPS" -> {
                val q = step.query.ifBlank { step.appName }
                _uiState.update { it.copy(appSearchQuery = q, pendingNavigationRoute = "control") }
                ActionResult(true, "Filtered installed apps for \"$q\".")
            }
            "OPEN_CAMERA" -> appControl.openCamera()
            "OPEN_GALLERY" -> appControl.openGallery()
            "OPEN_CALCULATOR" -> appControl.openCalculator()
            "OPEN_BROWSER" -> appControl.openBrowser(step.url.ifBlank { step.query })
            "OPEN_SETTINGS" -> deviceSettings.openSettingsTarget(step.settingsTarget.ifBlank { "main" })
            "NAV_HOME" -> JarvisNavigationAccessibilityService.performHome()
            "NAV_BACK" -> JarvisNavigationAccessibilityService.performBack()
            "NAV_RECENTS" -> JarvisNavigationAccessibilityService.performRecents()
            "SEARCH_CONTACTS" -> {
                val q = step.contactName.ifBlank { step.query }
                searchContacts(q)
                _uiState.update { it.copy(pendingNavigationRoute = "control") }
                ActionResult(true, "Searched contacts for \"$q\".")
            }
            "OPEN_DIALER" -> {
                val resolved = resolvePhoneNumber(step.phoneNumber, step.contactName)
                contactCall.openDialer(resolved)
            }
            "PLACE_CALL" -> {
                val resolved = resolvePhoneNumber(step.phoneNumber, step.contactName)
                if (resolved.isBlank()) {
                    ActionResult(false, "Could not find a phone number for \"${step.contactName}\". Please search contacts or enter the number.")
                } else {
                    contactCall.placeConfirmedCall(resolved, step.contactName.ifBlank { null })
                }
            }
            "PREPARE_SMS" -> {
                val resolved = resolvePhoneNumber(step.phoneNumber, step.contactName)
                _uiState.update {
                    it.copy(
                        smsRecipientName = step.contactName,
                        smsRecipientNumber = resolved,
                        smsBodyDraft = step.messageBody
                    )
                }
                messageControl.openConfirmedSmsDraft(resolved, step.messageBody)
            }
            "SHARE_TEXT" -> messageControl.shareTextViaSharesheet(step.messageBody.ifBlank { step.query })
            "DEVICE_STATUS" -> {
                refreshDeviceStatus()
                val ds = _uiState.value.deviceStatus
                val bat = if (ds.batteryPercent >= 0) "${ds.batteryPercent}% (${ds.chargeSource})" else "Unavailable"
                ActionResult(true, "Battery: $bat · Network: ${ds.networkType} · Calls: ${ds.callStateLabel}")
            }
            "OPEN_FILES" -> {
                _uiState.update { it.copy(pendingNavigationRoute = "files") }
                ActionResult(true, "Opened File Manager.")
            }
            "SEARCH_FILES" -> {
                _uiState.update { it.copy(safSearchQuery = step.query, pendingNavigationRoute = "files") }
                searchSafFiles(step.query)
                ActionResult(true, "Searching authorized files for \"${step.query}\".")
            }
            "SCREEN_EXPLAIN" -> {
                _uiState.update {
                    it.copy(
                        screenQuestion = step.query.ifBlank { it.screenQuestion },
                        pendingNavigationRoute = "screen"
                    )
                }
                ActionResult(true, "Opened Screen Assistant — tap Capture Screen to grant one-time consent.")
            }
            "SET_ALARM" -> automation.setAlarm(step.hour, step.minute, step.label)
            "SET_TIMER" -> automation.setTimer(step.durationSeconds, step.label)
            "CREATE_CALENDAR_EVENT" -> automation.createCalendarEvent(
                title = step.eventTitle.ifBlank { step.label },
                description = step.description
            )
            "OPEN_NAVIGATION" -> automation.openNavigation(step.destination.ifBlank { step.query })
            "UPDATE_PREFERENCE" -> applyPreferenceStep(step.preferenceKey, step.preferenceValue)
            "CHAT_REPLY" -> ActionResult(true, _uiState.value.lastIntentPlan?.spokenReply.orEmpty().ifBlank { step.description })
            else -> ActionResult(
                false,
                step.description.ifBlank {
                    "This action is restricted by Android security policies and was not executed."
                }
            )
        }

        showFeedback(result.message, isError = !result.success)
        recordLog(
            category = "Action",
            title = step.title.ifBlank { step.actionType },
            detail = result.message,
            status = when {
                step.actionType == "UNSUPPORTED" -> ActivityLogStatus.BLOCKED
                result.success -> ActivityLogStatus.EXECUTED
                else -> ActivityLogStatus.ERROR
            }
        )
    }

    private fun applyPreferenceStep(key: String, value: String): ActionResult {
        return when (key.trim().lowercase()) {
            "language" -> {
                val matched = SupportedLanguages.all.firstOrNull {
                    it.code.equals(value, ignoreCase = true) || it.name.equals(value, ignoreCase = true)
                }
                if (matched != null) {
                    updatePreferences { it.copy(languageCode = matched.code) }
                    ActionResult(true, "Switched language to ${matched.name} (${matched.nativeName}).")
                } else ActionResult(false, "Unsupported language: $value")
            }
            "darktheme", "theme" -> {
                val dark = value.equals("true", ignoreCase = true) || value.equals("dark", ignoreCase = true)
                updatePreferences { it.copy(darkTheme = dark) }
                ActionResult(true, if (dark) "Enabled Dark theme." else "Enabled Light theme.")
            }
            "voice" -> {
                val preset = SupportedVoices.all.firstOrNull { it.id.equals(value, ignoreCase = true) }
                if (preset != null) {
                    updatePreferences { it.copy(voiceName = preset.id) }
                    ActionResult(true, "Updated voice preset to ${preset.id}.")
                } else ActionResult(false, "Unknown voice preset: $value")
            }
            "biometricguard" -> {
                val enabled = value.equals("true", ignoreCase = true)
                updatePreferences { it.copy(requireBiometricForSensitive = enabled) }
                ActionResult(true, if (enabled) "Biometric guard enabled." else "Biometric guard disabled.")
            }
            else -> ActionResult(false, "Unsupported app preference: $key")
        }
    }

    private fun resolvePhoneNumber(explicitNumber: String, contactName: String): String {
        val clean = contactCall.sanitizePhoneNumber(explicitNumber)
        if (clean.isNotEmpty()) return clean
        if (contactName.isBlank() || !contactCall.hasReadContactsPermission()) return ""
        return contactCall.searchContacts(contactName, limit = 1)
            .getOrNull()
            ?.firstOrNull()
            ?.phoneNumber
            ?.let { contactCall.sanitizePhoneNumber(it) }
            .orEmpty()
    }

    // --- Direct Phone Controls & Confirmation Gate ---

    fun updateAppSearchQuery(query: String) {
        _uiState.update { it.copy(appSearchQuery = query) }
    }

    fun launchInstalledApp(app: InstalledAppInfo) {
        val res = appControl.launchAppByPackage(app.packageName, app.label)
        showFeedback(res.message, !res.success)
        recordLog("Apps", "Open ${app.label}", res.message, if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.ERROR)
    }

    fun launchQuickUtility(key: String) {
        val res = when (key) {
            "camera" -> appControl.openCamera()
            "gallery" -> appControl.openGallery()
            "calculator" -> appControl.openCalculator()
            "browser" -> appControl.openBrowser("")
            "youtube" -> appControl.launchAppByName("YouTube")
            "whatsapp" -> appControl.launchAppByName("WhatsApp")
            "maps" -> appControl.launchAppByName("Google Maps")
            "settings" -> deviceSettings.openSettingsTarget("main")
            "wifi" -> deviceSettings.openSettingsTarget("wifi")
            "bluetooth" -> deviceSettings.openSettingsTarget("bluetooth")
            "location" -> deviceSettings.openSettingsTarget("location")
            "display" -> deviceSettings.openSettingsTarget("display")
            "accessibility" -> deviceSettings.openSettingsTarget("accessibility")
            "nav_home" -> JarvisNavigationAccessibilityService.performHome()
            "nav_back" -> JarvisNavigationAccessibilityService.performBack()
            "nav_recents" -> JarvisNavigationAccessibilityService.performRecents()
            else -> ActionResult(false, "Unknown action.")
        }
        showFeedback(res.message, !res.success)
        recordLog("Control", key.uppercase(), res.message, if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.BLOCKED)
    }

    fun searchContacts(query: String) {
        _uiState.update { it.copy(contactSearchQuery = query, contactsError = null) }
        viewModelScope.launch(Dispatchers.IO) {
            val res = contactCall.searchContacts(query)
            _uiState.update { state ->
                res.fold(
                    onSuccess = { list -> state.copy(contacts = list, contactsError = null) },
                    onFailure = { err -> state.copy(contacts = emptyList(), contactsError = err.message) }
                )
            }
        }
    }

    fun openDialerWith(number: String) {
        val res = contactCall.openDialer(number)
        showFeedback(res.message, !res.success)
        recordLog("Call", "Open dialer", res.message, if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.ERROR)
    }

    fun requestCallConfirmation(displayName: String, phoneNumber: String) {
        val clean = contactCall.sanitizePhoneNumber(phoneNumber)
        if (clean.isEmpty()) {
            showFeedback("Please enter a valid phone number.", isError = true)
            return
        }
        _uiState.update {
            it.copy(
                pendingConfirmation = PendingConfirmation.PlaceCall(
                    displayName = displayName,
                    phoneNumber = clean,
                    requiresBiometric = it.preferences.requireBiometricForSensitive
                )
            )
        }
        recordLog("Call", "Confirmation requested", "Call ${displayName.ifBlank { clean }}", ActivityLogStatus.AWAITING_CONFIRMATION)
    }

    fun updateSmsDraft(name: String? = null, number: String? = null, body: String? = null) {
        _uiState.update {
            it.copy(
                smsRecipientName = name ?: it.smsRecipientName,
                smsRecipientNumber = number ?: it.smsRecipientNumber,
                smsBodyDraft = body ?: it.smsBodyDraft
            )
        }
    }

    fun requestSmsConfirmation() {
        val state = _uiState.value
        val number = contactCall.sanitizePhoneNumber(state.smsRecipientNumber)
        val body = state.smsBodyDraft.trim()
        if (number.isEmpty() || body.isEmpty()) {
            showFeedback(
                if (state.isHindi) "कृपया प्राप्तकर्ता का नंबर और संदेश दोनों भरें।" else "Enter both recipient number and message text.",
                isError = true
            )
            return
        }
        _uiState.update {
            it.copy(
                pendingConfirmation = PendingConfirmation.PrepareSms(
                    recipientName = state.smsRecipientName,
                    phoneNumber = number,
                    messageBody = body,
                    requiresBiometric = state.preferences.requireBiometricForSensitive
                )
            )
        }
        recordLog("SMS", "Confirmation requested", "SMS draft to $number", ActivityLogStatus.AWAITING_CONFIRMATION)
    }

    fun shareText(text: String) {
        val res = messageControl.shareTextViaSharesheet(text)
        showFeedback(res.message, !res.success)
        recordLog("Share", "Android Sharesheet", res.message, if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.ERROR)
    }

    fun runQuickAutomation(kind: String, arg1: String = "", hour: Int = 7, minute: Int = 0, durationSec: Int = 300) {
        val res = when (kind) {
            "alarm" -> automation.setAlarm(hour, minute, arg1.ifBlank { "JARVIS Alarm" })
            "timer" -> automation.setTimer(durationSec, arg1.ifBlank { "JARVIS Timer" })
            "calendar" -> automation.createCalendarEvent(arg1.ifBlank { "JARVIS Reminder" })
            "navigation" -> automation.openNavigation(arg1)
            else -> ActionResult(false, "Unknown automation action.")
        }
        showFeedback(res.message, !res.success)
        recordLog("Automation", kind.uppercase(), res.message, if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.ERROR)
    }

    fun confirmPendingAction() {
        val pending = _uiState.value.pendingConfirmation ?: return
        _uiState.update { it.copy(pendingConfirmation = null) }

        when (pending) {
            is PendingConfirmation.PlaceCall -> {
                val res = contactCall.placeConfirmedCall(pending.phoneNumber, pending.displayName.ifBlank { null })
                showFeedback(res.message, !res.success)
                recordLog("Call", "Confirmed call", res.message, if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.ERROR)
            }
            is PendingConfirmation.PrepareSms -> {
                val res = messageControl.openConfirmedSmsDraft(pending.phoneNumber, pending.messageBody)
                showFeedback(res.message, !res.success)
                recordLog("SMS", "Opened SMS draft", res.message, if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.ERROR)
            }
            is PendingConfirmation.DeleteFile -> {
                viewModelScope.launch {
                    val res = fileManager.deleteFile(Uri.parse(pending.file.uriString), pending.file.name)
                    showFeedback(res.message, !res.success)
                    recordLog("Files", "Delete ${pending.file.name}", res.message, if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.ERROR)
                    reloadCurrentSafFolder()
                }
            }
            is PendingConfirmation.RenameFile -> {
                viewModelScope.launch {
                    val res = fileManager.renameFile(Uri.parse(pending.file.uriString), pending.newName)
                    showFeedback(res.message, !res.success)
                    recordLog("Files", "Rename ${pending.file.name}", res.message, if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.ERROR)
                    reloadCurrentSafFolder()
                }
            }
            is PendingConfirmation.CopyOrMoveFile -> {
                viewModelScope.launch {
                    val src = Uri.parse(pending.file.uriString)
                    val dst = Uri.parse(pending.targetFolderUri)
                    val res = if (pending.isMove) fileManager.moveFile(src, dst) else fileManager.copyFile(src, dst)
                    showFeedback(res.message, !res.success)
                    recordLog(
                        "Files",
                        "${if (pending.isMove) "Move" else "Copy"} ${pending.file.name}",
                        res.message,
                        if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.ERROR
                    )
                    reloadCurrentSafFolder()
                }
            }
            is PendingConfirmation.AutomationStep -> {
                executeSingleStep(pending.step)
                advanceQueue()
            }
        }
    }

    fun cancelPendingAction(cancelEntireQueue: Boolean = true) {
        val pending = _uiState.value.pendingConfirmation
        if (pending != null) {
            recordLog("Security", "Cancelled: ${pending.title}", pending.summary, ActivityLogStatus.CANCELLED)
        }
        if (cancelEntireQueue) {
            _uiState.update { it.copy(pendingConfirmation = null, queuedSteps = emptyList(), currentStepIndex = 0) }
        } else {
            advanceQueue()
        }
    }

    // --- SAF File Manager ---

    fun onSafFolderPicked(treeUri: Uri, flags: Int) {
        fileManager.persistTreePermission(treeUri, flags)
        val pendingSrc = _uiState.value.pendingFileTransferSource
        if (pendingSrc != null) {
            val isMove = _uiState.value.pendingFileTransferIsMove
            val targetLabel = fileManager.getFolderDisplayName(treeUri)
            _uiState.update {
                it.copy(
                    pendingFileTransferSource = null,
                    pendingConfirmation = PendingConfirmation.CopyOrMoveFile(
                        file = pendingSrc,
                        targetFolderUri = treeUri.toString(),
                        targetFolderLabel = targetLabel,
                        isMove = isMove
                    )
                )
            }
            return
        }

        val name = fileManager.getFolderDisplayName(treeUri)
        updatePreferences { it.copy(savedSafFolderUri = treeUri.toString()) }
        _uiState.update { it.copy(safFolderUri = treeUri.toString(), safFolderName = name, safSearchQuery = "") }
        recordLog("Files", "Authorized folder", name, ActivityLogStatus.EXECUTED)
        loadSafFolder(treeUri)
    }

    fun loadSafFolder(folderUri: Uri) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingFiles = true, filesError = null) }
            val res = fileManager.listFiles(folderUri)
            _uiState.update { state ->
                res.fold(
                    onSuccess = { list -> state.copy(isLoadingFiles = false, safFiles = list, filesError = null) },
                    onFailure = { err -> state.copy(isLoadingFiles = false, safFiles = emptyList(), filesError = err.message) }
                )
            }
        }
    }

    fun reloadCurrentSafFolder() {
        val uriStr = _uiState.value.safFolderUri ?: return
        loadSafFolder(Uri.parse(uriStr))
    }

    fun searchSafFiles(query: String) {
        _uiState.update { it.copy(safSearchQuery = query) }
        val uriStr = _uiState.value.safFolderUri ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingFiles = true, filesError = null) }
            val res = fileManager.searchFiles(Uri.parse(uriStr), query)
            _uiState.update { state ->
                res.fold(
                    onSuccess = { list -> state.copy(isLoadingFiles = false, safFiles = list, filesError = null) },
                    onFailure = { err -> state.copy(isLoadingFiles = false, filesError = err.message) }
                )
            }
        }
    }

    fun openSafItem(item: SafFileItem) {
        if (item.isDirectory) {
            val uri = Uri.parse(item.uriString)
            _uiState.update { it.copy(safFolderUri = item.uriString, safFolderName = item.name) }
            loadSafFolder(uri)
            return
        }
        val res = fileManager.openFile(Uri.parse(item.uriString), item.mimeType)
        showFeedback(res.message, !res.success)
        recordLog("Files", "Open ${item.name}", res.message, if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.ERROR)
    }

    fun openSinglePickedDocument(uri: Uri) {
        val res = fileManager.openFile(uri, null)
        showFeedback(res.message, !res.success)
        recordLog("Files", "Open selected document", res.message, if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.ERROR)
    }

    fun createSafSubfolder(name: String) {
        val uriStr = _uiState.value.safFolderUri ?: return
        viewModelScope.launch {
            val res = fileManager.createFolder(Uri.parse(uriStr), name)
            showFeedback(res.message, !res.success)
            recordLog("Files", "Create folder", res.message, if (res.success) ActivityLogStatus.EXECUTED else ActivityLogStatus.ERROR)
            reloadCurrentSafFolder()
        }
    }

    fun requestRenameFile(file: SafFileItem, newName: String) {
        val clean = newName.trim()
        if (clean.isEmpty()) return
        _uiState.update {
            it.copy(pendingConfirmation = PendingConfirmation.RenameFile(file = file, newName = clean))
        }
    }

    fun beginFileCopyOrMove(file: SafFileItem, isMove: Boolean) {
        _uiState.update {
            it.copy(pendingFileTransferSource = file, pendingFileTransferIsMove = isMove)
        }
    }

    fun cancelFileCopyOrMoveSelection() {
        _uiState.update { it.copy(pendingFileTransferSource = null) }
    }

    fun requestDeleteFile(file: SafFileItem) {
        _uiState.update {
            it.copy(
                pendingConfirmation = PendingConfirmation.DeleteFile(
                    file = file,
                    requiresBiometric = it.preferences.requireBiometricForSensitive
                )
            )
        }
        recordLog("Files", "Delete confirmation requested", file.name, ActivityLogStatus.AWAITING_CONFIRMATION)
    }

    // --- Screen Assistant (User-consented single-frame MediaProjection) ---

    fun updateScreenQuestion(text: String) {
        _uiState.update { it.copy(screenQuestion = text.take(600)) }
    }

    fun startConsentedScreenCapture(resultCode: Int, data: Intent) {
        _uiState.update {
            it.copy(
                isCapturingScreen = true,
                isAnalyzingScreen = false,
                screenError = null,
                screenExplanation = null,
                screenPrivacyNotice = null
            )
        }
        ScreenCaptureService.startSingleFrameCapture(appContext, resultCode, data)
    }

    fun onScreenCaptureDenied() {
        val msg = if (_uiState.value.isHindi) {
            "स्क्रीन कैप्चर अनुमति अस्वीकृत की गई। कोई स्क्रीनशॉट नहीं लिया गया।"
        } else {
            "Screen capture permission was declined. No screenshot was taken."
        }
        _uiState.update { it.copy(isCapturingScreen = false, screenError = msg) }
        recordLog("Screen", "Consent declined", msg, ActivityLogStatus.CANCELLED)
    }

    private fun analyzeCapturedScreenshot(base64: String, mimeType: String) {
        viewModelScope.launch {
            val state = _uiState.value
            val res = apiClient.analyzeScreenFrame(
                imageBase64 = base64,
                mimeType = mimeType,
                question = state.screenQuestion.ifBlank { null },
                languageCode = state.preferences.languageCode
            )
            res.fold(
                onSuccess = { dto ->
                    _uiState.update {
                        it.copy(
                            isAnalyzingScreen = false,
                            screenExplanation = dto.explanation,
                            screenPrivacyNotice = dto.privacyNotice,
                            screenError = null
                        )
                    }
                    if (state.preferences.speakCommandReplies && dto.explanation.isNotBlank()) {
                        speechHelper.speak(dto.explanation, state.preferences.languageCode)
                    }
                    recordLog("Screen", "Analyzed screen frame", dto.explanation.take(140), ActivityLogStatus.EXECUTED)
                },
                onFailure = { err ->
                    val msg = err.message ?: "Failed to analyze screen."
                    _uiState.update { it.copy(isAnalyzingScreen = false, screenError = msg) }
                    recordLog("Screen", "Screen analysis error", msg, ActivityLogStatus.ERROR)
                }
            )
        }
    }

    fun clearScreenResult() {
        _uiState.update {
            it.copy(screenExplanation = null, screenPrivacyNotice = null, screenError = null)
        }
    }

    private fun showFeedback(message: String, isError: Boolean) {
        _uiState.update { it.copy(lastFeedbackBanner = message, lastFeedbackIsError = isError) }
    }

    // --- AI Text Chat ---

    fun updateChatDraft(text: String) {
        _uiState.update { it.copy(chatDraft = text.take(8000)) }
    }

    fun startNewConversation() {
        apiClient.cancelActiveStream()
        _uiState.update { it.copy(activeConversationId = null, isStreamingReply = false) }
    }

    fun selectConversation(id: String) {
        _uiState.update { it.copy(activeConversationId = id) }
    }

    fun deleteConversation(id: String) {
        _uiState.update { state ->
            val remaining = state.conversations.filterNot { it.id == id }
            state.copy(
                conversations = remaining,
                activeConversationId = if (state.activeConversationId == id) null else state.activeConversationId
            )
        }
        persistConversations()
    }

    fun clearAllConversations() {
        apiClient.cancelActiveStream()
        _uiState.update { it.copy(conversations = emptyList(), activeConversationId = null, isStreamingReply = false) }
        viewModelScope.launch { localStore.clearConversations() }
    }

    fun stopStreamingReply() {
        apiClient.cancelActiveStream()
        _uiState.update { it.copy(isStreamingReply = false) }
    }

    fun sendChatMessage(overrideText: String? = null) {
        val state = _uiState.value
        val text = (overrideText ?: state.chatDraft).trim()
        if (text.isEmpty() || state.isStreamingReply) return

        val now = System.currentTimeMillis()
        val userMsg = ChatMessage(
            id = UUID.randomUUID().toString(),
            role = MessageRole.USER,
            content = text,
            timestampMs = now
        )
        val assistantMsgId = UUID.randomUUID().toString()
        val placeholder = ChatMessage(
            id = assistantMsgId,
            role = MessageRole.ASSISTANT,
            content = "",
            timestampMs = now
        )

        val existing = state.activeConversation
        val targetConvoId = existing?.id ?: UUID.randomUUID().toString()
        val priorHistory = existing?.messages.orEmpty()

        val updatedList = if (existing == null) {
            val title = text.replace(Regex("\\s+"), " ").let {
                if (it.length <= 42) it else it.take(42).trim() + "…"
            }
            listOf(
                Conversation(
                    id = targetConvoId,
                    title = title,
                    languageCode = state.preferences.languageCode,
                    createdAtMs = now,
                    updatedAtMs = now,
                    messages = listOf(userMsg, placeholder)
                )
            ) + state.conversations
        } else {
            state.conversations.map { convo ->
                if (convo.id == targetConvoId) {
                    convo.copy(updatedAtMs = now, messages = convo.messages + userMsg + placeholder)
                } else convo
            }.sortedByDescending { it.updatedAtMs }
        }

        _uiState.update {
            it.copy(
                conversations = updatedList,
                activeConversationId = targetConvoId,
                chatDraft = "",
                isStreamingReply = true
            )
        }

        viewModelScope.launch {
            val result = apiClient.streamChat(
                message = text,
                history = priorHistory,
                languageCode = state.preferences.languageCode,
                userDisplayName = state.preferences.displayName,
                onChunk = { delta ->
                    _uiState.update { current ->
                        current.copy(
                            conversations = current.conversations.map { convo ->
                                if (convo.id != targetConvoId) convo
                                else convo.copy(
                                    updatedAtMs = System.currentTimeMillis(),
                                    messages = convo.messages.map { m ->
                                        if (m.id == assistantMsgId) m.copy(content = m.content + delta) else m
                                    }
                                )
                            }
                        )
                    }
                }
            )

            result.onFailure { err ->
                val message = err.message ?: "Unable to connect to JARVIS AI server."
                _uiState.update { current ->
                    current.copy(
                        conversations = current.conversations.map { convo ->
                            if (convo.id != targetConvoId) convo
                            else convo.copy(
                                messages = convo.messages.map { m ->
                                    if (m.id == assistantMsgId) {
                                        m.copy(content = message, isError = true, timestampMs = System.currentTimeMillis())
                                    } else m
                                }
                            )
                        }
                    )
                }
            }

            _uiState.update { it.copy(isStreamingReply = false) }
            persistConversations()
        }
    }

    // --- Real-Time Gemini Live Voice ---

    fun startVoiceSession() {
        stopVoiceSession(keepTranscript = true)
        val prefs = _uiState.value.preferences
        audioEngine.isMuted = false
        audioEngine.isSpeakerMuted = false

        _uiState.update {
            it.copy(
                voiceState = VoiceConnectionState.CONNECTING,
                isMicMuted = false,
                isSpeakerMuted = false,
                micLevel = 0f,
                voiceError = null
            )
        }

        audioEngine.startPlayback()
        recordLog("Voice", "Started Live Voice session", "Voice: ${prefs.voiceName} · Lang: ${prefs.languageCode}", ActivityLogStatus.EXECUTED)

        liveSocket.connect(
            languageCode = prefs.languageCode,
            voiceName = prefs.voiceName,
            displayName = prefs.displayName,
            bearerToken = null,
            listener = object : GeminiLiveSocketClient.Listener {
                override fun onReady() {
                    _uiState.update { it.copy(voiceState = VoiceConnectionState.LISTENING, voiceError = null) }
                    audioEngine.startCapture(
                        scope = viewModelScope,
                        onPcmBase64 = { chunk -> liveSocket.sendPcm16k(chunk) },
                        onLevelChanged = { level -> _uiState.update { it.copy(micLevel = level) } },
                        onError = { err -> stopVoiceSession(keepTranscript = true, error = err) }
                    )
                }

                override fun onAudioChunk(base64Pcm24k: String) {
                    _uiState.update { it.copy(voiceState = VoiceConnectionState.SPEAKING) }
                    viewModelScope.launch(Dispatchers.IO) {
                        audioEngine.writePcm24kBase64(base64Pcm24k)
                    }
                }

                override fun onInputTranscript(text: String) {
                    userTranscriptBuffer.append(text)
                    _uiState.update { it.copy(liveUserDraft = userTranscriptBuffer.toString()) }
                }

                override fun onOutputTranscript(text: String) {
                    aiTranscriptBuffer.append(text)
                    _uiState.update { it.copy(liveAiDraft = aiTranscriptBuffer.toString()) }
                }

                override fun onInterrupted() {
                    audioEngine.interruptPlayback()
                    _uiState.update { it.copy(voiceState = VoiceConnectionState.LISTENING) }
                }

                override fun onTurnComplete() {
                    flushVoiceTurn()
                    _uiState.update {
                        if (it.voiceState == VoiceConnectionState.SPEAKING) {
                            it.copy(voiceState = VoiceConnectionState.LISTENING)
                        } else it
                    }
                }

                override fun onClosed(reason: String) {
                    flushVoiceTurn()
                    audioEngine.releaseAll()
                    _uiState.update { it.copy(voiceState = VoiceConnectionState.IDLE, micLevel = 0f) }
                }

                override fun onError(message: String) {
                    stopVoiceSession(keepTranscript = true, error = message)
                }
            }
        )
    }

    fun toggleMicMute() {
        val next = !_uiState.value.isMicMuted
        audioEngine.isMuted = next
        if (next) liveSocket.sendAudioStreamEnd()
        _uiState.update { it.copy(isMicMuted = next, micLevel = if (next) 0f else it.micLevel) }
    }

    fun toggleSpeakerMute() {
        val next = !_uiState.value.isSpeakerMuted
        audioEngine.isSpeakerMuted = next
        if (next) audioEngine.interruptPlayback()
        _uiState.update { it.copy(isSpeakerMuted = next) }
    }

    fun interruptAssistantSpeech() {
        audioEngine.interruptPlayback()
        _uiState.update {
            if (it.voiceState == VoiceConnectionState.SPEAKING) {
                it.copy(voiceState = VoiceConnectionState.LISTENING)
            } else it
        }
    }

    fun stopVoiceSession(keepTranscript: Boolean = true, error: String? = null) {
        flushVoiceTurn()
        liveSocket.disconnect()
        audioEngine.releaseAll()
        _uiState.update {
            it.copy(
                voiceState = if (error != null) VoiceConnectionState.ERROR else VoiceConnectionState.IDLE,
                voiceError = error,
                micLevel = 0f,
                liveTranscript = if (keepTranscript) it.liveTranscript else emptyList(),
                liveUserDraft = "",
                liveAiDraft = ""
            )
        }
    }

    fun onAppBackgrounded() {
        speechHelper.stopAll()
        val active = _uiState.value.voiceState in setOf(
            VoiceConnectionState.LISTENING,
            VoiceConnectionState.SPEAKING,
            VoiceConnectionState.CONNECTING
        )
        if (active && !_uiState.value.isMicMuted) {
            toggleMicMute()
        }
    }

    private fun flushVoiceTurn() {
        val userText = userTranscriptBuffer.toString().trim()
        val aiText = aiTranscriptBuffer.toString().trim()
        userTranscriptBuffer.clear()
        aiTranscriptBuffer.clear()

        if (userText.isEmpty() && aiText.isEmpty()) {
            _uiState.update { it.copy(liveUserDraft = "", liveAiDraft = "") }
            return
        }

        val appended = buildList {
            if (userText.isNotEmpty()) add(LiveTranscriptLine(UUID.randomUUID().toString(), MessageRole.USER, userText))
            if (aiText.isNotEmpty()) add(LiveTranscriptLine(UUID.randomUUID().toString(), MessageRole.ASSISTANT, aiText))
        }

        _uiState.update { state ->
            var updatedConvos = state.conversations
            if (userText.isNotEmpty() && aiText.isNotEmpty()) {
                val now = System.currentTimeMillis()
                val title = "Voice: " + userText.take(36)
                val convo = Conversation(
                    id = UUID.randomUUID().toString(),
                    title = title,
                    languageCode = state.preferences.languageCode,
                    createdAtMs = now,
                    updatedAtMs = now,
                    messages = listOf(
                        ChatMessage(UUID.randomUUID().toString(), MessageRole.USER, userText, now),
                        ChatMessage(UUID.randomUUID().toString(), MessageRole.ASSISTANT, aiText, now)
                    )
                )
                updatedConvos = listOf(convo) + state.conversations
            }
            state.copy(
                liveTranscript = (state.liveTranscript + appended).takeLast(40),
                liveUserDraft = "",
                liveAiDraft = "",
                conversations = updatedConvos
            )
        }
        persistConversations()
    }

    private fun persistConversations() {
        val state = _uiState.value
        viewModelScope.launch {
            localStore.saveConversations(state.conversations, state.preferences.saveLocalHistory)
        }
    }

    override fun onCleared() {
        super.onCleared()
        apiClient.cancelActiveStream()
        liveSocket.disconnect()
        audioEngine.releaseAll()
        speechHelper.release()
        ScreenCaptureService.emergencyStop(appContext)
    }
}
