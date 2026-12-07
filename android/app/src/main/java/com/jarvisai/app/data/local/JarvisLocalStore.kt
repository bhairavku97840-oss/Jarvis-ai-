package com.jarvisai.app.data.local

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.jarvisai.app.data.model.ActivityLogEntry
import com.jarvisai.app.data.model.Conversation
import com.jarvisai.app.data.model.UserPreferences
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File

private val Context.jarvisDataStore by preferencesDataStore(name = "jarvis_preferences")

/**
 * Private app-internal storage for preferences, conversation history, and user-clearable
 * phone-control activity logs. Never stores passwords, PINs, OTPs, or Gemini API keys.
 */
class JarvisLocalStore(private val context: Context) {

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val historyFile: File
        get() = File(context.filesDir, "conversations_v1.json")

    private val activityLogFile: File
        get() = File(context.filesDir, "activity_log_v1.json")

    private object Keys {
        val DISPLAY_NAME = stringPreferencesKey("display_name")
        val LANGUAGE = stringPreferencesKey("language_code")
        val VOICE = stringPreferencesKey("voice_name")
        val DARK_THEME = booleanPreferencesKey("dark_theme")
        val SAVE_HISTORY = booleanPreferencesKey("save_local_history")
        val GUEST_ACTIVE = booleanPreferencesKey("guest_session_active")
        val BIOMETRIC_GUARD = booleanPreferencesKey("require_biometric_sensitive")
        val SPEAK_REPLIES = booleanPreferencesKey("speak_command_replies")
        val SAF_FOLDER_URI = stringPreferencesKey("saved_saf_folder_uri")
    }

    suspend fun loadPreferences(): UserPreferences {
        val prefs = context.jarvisDataStore.data.first()
        return UserPreferences(
            displayName = prefs[Keys.DISPLAY_NAME]?.take(60)?.ifBlank { "Guest User" } ?: "Guest User",
            languageCode = prefs[Keys.LANGUAGE] ?: "hi",
            voiceName = prefs[Keys.VOICE] ?: "Zephyr",
            darkTheme = prefs[Keys.DARK_THEME] ?: true,
            saveLocalHistory = prefs[Keys.SAVE_HISTORY] ?: true,
            guestSessionActive = prefs[Keys.GUEST_ACTIVE] ?: false,
            requireBiometricForSensitive = prefs[Keys.BIOMETRIC_GUARD] ?: true,
            speakCommandReplies = prefs[Keys.SPEAK_REPLIES] ?: true,
            savedSafFolderUri = prefs[Keys.SAF_FOLDER_URI]?.takeIf { it.isNotBlank() }
        )
    }

    suspend fun savePreferences(value: UserPreferences) {
        context.jarvisDataStore.edit { prefs ->
            prefs[Keys.DISPLAY_NAME] = value.displayName.trim().take(60).ifBlank { "Guest User" }
            prefs[Keys.LANGUAGE] = value.languageCode
            prefs[Keys.VOICE] = value.voiceName
            prefs[Keys.DARK_THEME] = value.darkTheme
            prefs[Keys.SAVE_HISTORY] = value.saveLocalHistory
            prefs[Keys.GUEST_ACTIVE] = value.guestSessionActive
            prefs[Keys.BIOMETRIC_GUARD] = value.requireBiometricForSensitive
            prefs[Keys.SPEAK_REPLIES] = value.speakCommandReplies
            if (value.savedSafFolderUri.isNullOrBlank()) {
                prefs.remove(Keys.SAF_FOLDER_URI)
            } else {
                prefs[Keys.SAF_FOLDER_URI] = value.savedSafFolderUri
            }
        }
    }

    suspend fun loadConversations(): List<Conversation> = withContext(Dispatchers.IO) {
        if (!historyFile.exists()) return@withContext emptyList()
        runCatching {
            val raw = historyFile.readText(Charsets.UTF_8)
            json.decodeFromString<List<Conversation>>(raw)
                .sortedByDescending { it.updatedAtMs }
                .take(40)
        }.getOrElse { emptyList() }
    }

    suspend fun saveConversations(items: List<Conversation>, enabled: Boolean) = withContext(Dispatchers.IO) {
        if (!enabled) {
            if (historyFile.exists()) historyFile.delete()
            return@withContext
        }
        val capped = items
            .take(40)
            .map { convo -> convo.copy(title = convo.title.take(120), messages = convo.messages.takeLast(100)) }
        writeAtomic(historyFile, "conversations_v1.tmp", json.encodeToString(capped))
    }

    suspend fun clearConversations() = withContext(Dispatchers.IO) {
        if (historyFile.exists()) historyFile.delete()
    }

    suspend fun loadActivityLogs(): List<ActivityLogEntry> = withContext(Dispatchers.IO) {
        if (!activityLogFile.exists()) return@withContext emptyList()
        runCatching {
            val raw = activityLogFile.readText(Charsets.UTF_8)
            json.decodeFromString<List<ActivityLogEntry>>(raw)
                .sortedByDescending { it.timestampMs }
                .take(150)
        }.getOrElse { emptyList() }
    }

    suspend fun saveActivityLogs(items: List<ActivityLogEntry>) = withContext(Dispatchers.IO) {
        val capped = items.take(150).map {
            it.copy(title = it.title.take(120), detail = it.detail.take(360))
        }
        writeAtomic(activityLogFile, "activity_log_v1.tmp", json.encodeToString(capped))
    }

    suspend fun clearActivityLogs() = withContext(Dispatchers.IO) {
        if (activityLogFile.exists()) activityLogFile.delete()
    }

    private fun writeAtomic(target: File, tmpName: String, content: String) {
        runCatching {
            val tmp = File(context.filesDir, tmpName)
            tmp.writeText(content, Charsets.UTF_8)
            if (!tmp.renameTo(target)) {
                target.writeText(content, Charsets.UTF_8)
                tmp.delete()
            }
        }
    }
}
