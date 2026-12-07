package com.jarvisai.app.data.model

import kotlinx.serialization.Serializable

@Serializable
enum class MessageRole {
    USER,
    ASSISTANT
}

@Serializable
data class ChatMessage(
    val id: String,
    val role: MessageRole,
    val content: String,
    val timestampMs: Long,
    val isError: Boolean = false
)

@Serializable
data class Conversation(
    val id: String,
    val title: String,
    val languageCode: String = "hi",
    val createdAtMs: Long,
    val updatedAtMs: Long,
    val messages: List<ChatMessage> = emptyList()
)

@Serializable
data class UserPreferences(
    val displayName: String = "Guest User",
    val languageCode: String = "hi",
    val voiceName: String = "Zephyr",
    val darkTheme: Boolean = true,
    val saveLocalHistory: Boolean = true,
    val guestSessionActive: Boolean = false,
    val requireBiometricForSensitive: Boolean = true,
    val speakCommandReplies: Boolean = true,
    val savedSafFolderUri: String? = null
)

data class LanguageOption(
    val code: String,
    val name: String,
    val nativeName: String,
    val isRtl: Boolean = false,
    val welcomeGreeting: String
)

object SupportedLanguages {
    val all: List<LanguageOption> = listOf(
        LanguageOption(
            code = "hi",
            name = "Hindi",
            nativeName = "हिन्दी",
            welcomeGreeting = "नमस्ते! मैं आपका JARVIS AI असिस्टेंट हूँ। बताइए, मैं आपकी क्या मदद कर सकता हूँ?"
        ),
        LanguageOption(
            code = "en",
            name = "English",
            nativeName = "English",
            welcomeGreeting = "Hello! I am your JARVIS AI assistant. How can I help you today?"
        ),
        LanguageOption(
            code = "ur",
            name = "Urdu",
            nativeName = "اردو",
            isRtl = true,
            welcomeGreeting = "السلام علیکم! میں آپ کا JARVIS AI اسسٹنٹ ہوں۔ بتائیے، میں آپ کی کیا مدد کر سکتا ہوں؟"
        ),
        LanguageOption(
            code = "bn",
            name = "Bengali",
            nativeName = "বাংলা",
            welcomeGreeting = "নমস্কার! আমি আপনার JARVIS AI অ্যাসিস্ট্যান্ট। বলুন, কীভাবে সাহায্য করতে পারি?"
        ),
        LanguageOption(
            code = "ta",
            name = "Tamil",
            nativeName = "தமிழ்",
            welcomeGreeting = "வணக்கம்! நான் உங்கள் JARVIS AI உதவியாளர். இன்று எப்படி உதவ முடியும்?"
        ),
        LanguageOption(
            code = "te",
            name = "Telugu",
            nativeName = "తెలుగు",
            welcomeGreeting = "నమస్కారం! నేను మీ JARVIS AI అసిస్టెంట్. నేను మీకు ఎలా సహాయపడగలను?"
        ),
        LanguageOption(
            code = "mr",
            name = "Marathi",
            nativeName = "मराठी",
            welcomeGreeting = "नमस्कार! मी तुमचा JARVIS AI असिस्टंट आहे. मी तुम्हाला काय मदत करू शकतो?"
        ),
        LanguageOption(
            code = "gu",
            name = "Gujarati",
            nativeName = "ગુજરાતી",
            welcomeGreeting = "નમસ્તે! હું તમારો JARVIS AI આસિસ્ટન્ટ છું. હું તમને કેવી રીતે મદદ કરી શકું?"
        ),
        LanguageOption(
            code = "pa",
            name = "Punjabi",
            nativeName = "ਪੰਜਾਬੀ",
            welcomeGreeting = "ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਤੁਹਾਡਾ JARVIS AI ਅਸਿਸਟੈਂਟ ਹਾਂ। ਮੈਂ ਤੁਹਾਡੀ ਕੀ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ?"
        ),
        LanguageOption(
            code = "ml",
            name = "Malayalam",
            nativeName = "മലയാളം",
            welcomeGreeting = "നമസ്കാരം! ഞാൻ നിങ്ങളുടെ JARVIS AI അസിസ്റ്റന്റാണ്. ഇന്ന് എങ്ങനെ സഹായിക്കാം?"
        ),
        LanguageOption(
            code = "kn",
            name = "Kannada",
            nativeName = "ಕನ್ನಡ",
            welcomeGreeting = "ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ JARVIS AI ಅಸಿಸ್ಟೆಂಟ್. ನಾನು ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?"
        ),
        LanguageOption(
            code = "ar",
            name = "Arabic",
            nativeName = "العربية",
            isRtl = true,
            welcomeGreeting = "مرحباً! أنا مساعدك الشخصي JARVIS AI. كيف يمكنني مساعدتك اليوم؟"
        ),
        LanguageOption(
            code = "fr",
            name = "French",
            nativeName = "Français",
            welcomeGreeting = "Bonjour ! Je suis JARVIS AI. Comment puis-je vous aider ?"
        ),
        LanguageOption(
            code = "es",
            name = "Spanish",
            nativeName = "Español",
            welcomeGreeting = "¡Hola! Soy JARVIS AI. ¿En qué puedo ayudarte hoy?"
        ),
        LanguageOption(
            code = "de",
            name = "German",
            nativeName = "Deutsch",
            welcomeGreeting = "Hallo! Ich bin JARVIS AI. Wie kann ich Ihnen helfen?"
        ),
        LanguageOption(
            code = "ja",
            name = "Japanese",
            nativeName = "日本語",
            welcomeGreeting = "こんにちは！JARVIS AIです。何かお手伝いできますか？"
        ),
        LanguageOption(
            code = "pt",
            name = "Portuguese",
            nativeName = "Português",
            welcomeGreeting = "Olá! Sou o JARVIS AI. Como posso ajudar hoje?"
        )
    )

    fun byCode(code: String): LanguageOption = all.firstOrNull { it.code == code } ?: all.first()
}

data class VoicePreset(
    val id: String,
    val description: String
)

object SupportedVoices {
    val all: List<VoicePreset> = listOf(
        VoicePreset("Zephyr", "Warm & clear"),
        VoicePreset("Puck", "Friendly & brisk"),
        VoicePreset("Kore", "Calm & studio"),
        VoicePreset("Charon", "Deep & steady"),
        VoicePreset("Fenrir", "Rich & resonant")
    )
}

enum class VoiceConnectionState {
    IDLE,
    CONNECTING,
    LISTENING,
    SPEAKING,
    ERROR
}

data class LiveTranscriptLine(
    val id: String,
    val role: MessageRole,
    val text: String
)

@Serializable
data class ServerStatusDto(
    val geminiConfigured: Boolean = false,
    val liveVoiceReady: Boolean = false,
    val phoneControlReady: Boolean = false,
    val screenAssistantReady: Boolean = false,
    val firebaseConnected: Boolean = false,
    val phase: Int = 3,
    val rateLimitPerMinute: Int = 25,
    val supportedLanguagesCount: Int = 17
)

@Serializable
data class ChatHistoryItemDto(
    val role: String,
    val content: String
)

@Serializable
data class ChatRequestDto(
    val message: String,
    val history: List<ChatHistoryItemDto> = emptyList(),
    val language: String = "hi",
    val mode: String = "chat",
    val userDisplayName: String? = null
)

@Serializable
data class SseEventDto(
    val type: String = "",
    val text: String? = null,
    val error: String? = null,
    val code: String? = null
)

@Serializable
data class ErrorResponseDto(
    val error: String = "Request failed.",
    val code: String? = null
)

// --- Phone Control System Models ---

data class ActionResult(
    val success: Boolean,
    val message: String
)

data class InstalledAppInfo(
    val label: String,
    val packageName: String
)

data class ContactEntry(
    val id: String,
    val displayName: String,
    val phoneNumber: String
)

data class DeviceStatusSnapshot(
    val batteryPercent: Int = -1,
    val isCharging: Boolean = false,
    val chargeSource: String = "Unknown",
    val isOnline: Boolean = false,
    val networkType: String = "Unknown",
    val isMeteredNetwork: Boolean = false,
    val accessibilityEnabled: Boolean = false,
    val callStateLabel: String = "Not checked",
    val androidVersionLabel: String = ""
)

data class SafFileItem(
    val uriString: String,
    val name: String,
    val mimeType: String,
    val sizeBytes: Long,
    val isDirectory: Boolean,
    val lastModifiedMs: Long
)

@Serializable
enum class ActivityLogStatus {
    EXECUTED,
    AWAITING_CONFIRMATION,
    CANCELLED,
    BLOCKED,
    STOPPED,
    ERROR
}

@Serializable
data class ActivityLogEntry(
    val id: String,
    val timestampMs: Long,
    val category: String,
    val title: String,
    val detail: String,
    val status: ActivityLogStatus
)

@Serializable
data class PhoneIntentRequestDto(
    val command: String,
    val language: String = "hi",
    val availableApps: List<String> = emptyList()
)

@Serializable
data class PhoneActionStepDto(
    val actionType: String = "UNSUPPORTED",
    val title: String = "",
    val description: String = "",
    val requiresConfirmation: Boolean = false,
    val requiresBiometric: Boolean = false,
    val appName: String = "",
    val query: String = "",
    val url: String = "",
    val settingsTarget: String = "",
    val contactName: String = "",
    val phoneNumber: String = "",
    val messageBody: String = "",
    val hour: Int = -1,
    val minute: Int = -1,
    val durationSeconds: Int = -1,
    val label: String = "",
    val destination: String = "",
    val eventTitle: String = "",
    val preferenceKey: String = "",
    val preferenceValue: String = ""
)

@Serializable
data class PhoneIntentPlanDto(
    val isStopCommand: Boolean = false,
    val spokenReply: String = "",
    val summary: String = "",
    val steps: List<PhoneActionStepDto> = emptyList(),
    val createdAt: String? = null
)

@Serializable
data class ScreenAnalyzeRequestDto(
    val imageBase64: String,
    val mimeType: String = "image/jpeg",
    val question: String? = null,
    val language: String = "hi"
)

@Serializable
data class ScreenAnalyzeResponseDto(
    val explanation: String = "",
    val privacyNotice: String = "",
    val createdAt: String? = null
)

sealed class PendingConfirmation(
    open val title: String,
    open val summary: String,
    open val details: List<Pair<String, String>>,
    open val requiresBiometric: Boolean,
    open val isDestructive: Boolean = false
) {
    data class PlaceCall(
        val displayName: String,
        val phoneNumber: String,
        override val requiresBiometric: Boolean = true
    ) : PendingConfirmation(
        title = "Confirm Phone Call",
        summary = "JARVIS never places calls without your approval.",
        details = listOf("Recipient" to displayName.ifBlank { "Unknown" }, "Number" to phoneNumber),
        requiresBiometric = requiresBiometric
    )

    data class PrepareSms(
        val recipientName: String,
        val phoneNumber: String,
        val messageBody: String,
        override val requiresBiometric: Boolean = true
    ) : PendingConfirmation(
        title = "Confirm SMS Draft",
        summary = "Review recipient and message before opening your SMS app to send.",
        details = listOf(
            "To" to (if (recipientName.isNotBlank()) "$recipientName ($phoneNumber)" else phoneNumber),
            "Message" to messageBody
        ),
        requiresBiometric = requiresBiometric
    )

    data class DeleteFile(
        val file: SafFileItem,
        override val requiresBiometric: Boolean = true
    ) : PendingConfirmation(
        title = "Confirm File Deletion",
        summary = "This permanently deletes the file from your authorized folder.",
        details = listOf("File" to file.name, "Type" to file.mimeType),
        requiresBiometric = requiresBiometric,
        isDestructive = true
    )

    data class RenameFile(
        val file: SafFileItem,
        val newName: String
    ) : PendingConfirmation(
        title = "Confirm Rename",
        summary = "Rename this item inside your authorized folder?",
        details = listOf("Current name" to file.name, "New name" to newName),
        requiresBiometric = false
    )

    data class CopyOrMoveFile(
        val file: SafFileItem,
        val targetFolderUri: String,
        val targetFolderLabel: String,
        val isMove: Boolean
    ) : PendingConfirmation(
        title = if (isMove) "Confirm Move File" else "Confirm Copy File",
        summary = if (isMove) {
            "Copy the file to the chosen folder and remove the original."
        } else {
            "Create a copy in the chosen destination folder."
        },
        details = listOf("File" to file.name, "Destination" to targetFolderLabel),
        requiresBiometric = isMove
    )

    data class AutomationStep(
        val step: PhoneActionStepDto,
        val stepIndex: Int,
        val totalSteps: Int
    ) : PendingConfirmation(
        title = "Approve Step ${stepIndex + 1} of $totalSteps",
        summary = step.title.ifBlank { step.actionType },
        details = listOfNotNull(
            "Action" to step.actionType,
            step.description.takeIf { it.isNotBlank() }?.let { "Details" to it },
            step.appName.takeIf { it.isNotBlank() }?.let { "App" to it },
            step.phoneNumber.takeIf { it.isNotBlank() }?.let { "Number" to it },
            step.contactName.takeIf { it.isNotBlank() }?.let { "Contact" to it },
            step.messageBody.takeIf { it.isNotBlank() }?.let { "Message" to it },
            step.destination.takeIf { it.isNotBlank() }?.let { "Destination" to it },
            step.eventTitle.takeIf { it.isNotBlank() }?.let { "Event" to it },
            if (step.hour in 0..23 && step.minute in 0..59) {
                "Time" to String.format("%02d:%02d", step.hour, step.minute)
            } else null
        ),
        requiresBiometric = step.requiresBiometric
    )
}

