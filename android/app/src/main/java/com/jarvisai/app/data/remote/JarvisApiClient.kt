package com.jarvisai.app.data.remote

import com.jarvisai.app.BuildConfig
import com.jarvisai.app.data.model.ChatHistoryItemDto
import com.jarvisai.app.data.model.ChatMessage
import com.jarvisai.app.data.model.ChatRequestDto
import com.jarvisai.app.data.model.ErrorResponseDto
import com.jarvisai.app.data.model.MessageRole
import com.jarvisai.app.data.model.ServerStatusDto
import com.jarvisai.app.data.model.SseEventDto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

/**
 * Communicates exclusively with the JARVIS AI secure backend.
 * Gemini API keys NEVER reside in Android code.
 */
class JarvisApiClient(
    private val baseUrl: String = BuildConfig.BACKEND_BASE_URL,
    private val authTokenProvider: (suspend () -> String?)? = null
) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(90, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    @Volatile
    private var activeCall: Call? = null

    fun cancelActiveStream() {
        activeCall?.cancel()
        activeCall = null
    }

    suspend fun fetchStatus(): Result<ServerStatusDto> = withContext(Dispatchers.IO) {
        runCatching {
            val request = Request.Builder()
                .url("$baseUrl/api/status")
                .header("Accept", "application/json")
                .header("X-Jarvis-Client", "android")
                .get()
                .build()

            httpClient.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    throw IOException("Backend status HTTP ${response.code}")
                }
                json.decodeFromString<ServerStatusDto>(body)
            }
        }
    }

    suspend fun streamChat(
        message: String,
        history: List<ChatMessage>,
        languageCode: String,
        userDisplayName: String?,
        onChunk: (String) -> Unit
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val cleanHistory = history
                .filter { !it.isError && it.content.isNotBlank() }
                .takeLast(20)
                .map {
                    ChatHistoryItemDto(
                        role = if (it.role == MessageRole.ASSISTANT) "assistant" else "user",
                        content = it.content
                    )
                }

            val payload = ChatRequestDto(
                message = message.trim(),
                history = cleanHistory,
                language = languageCode,
                mode = "chat",
                userDisplayName = userDisplayName?.takeIf { it.isNotBlank() && it != "Guest User" }
            )

            val mediaType = "application/json; charset=utf-8".toMediaType()
            val builder = Request.Builder()
                .url("$baseUrl/api/chat/stream")
                .header("Accept", "text/event-stream")
                .header("X-Requested-With", "XMLHttpRequest")
                .header("X-Jarvis-Client", "android")
                .post(json.encodeToString(payload).toRequestBody(mediaType))

            authTokenProvider?.invoke()?.takeIf { it.isNotBlank() }?.let { token ->
                builder.header("Authorization", "Bearer $token")
            }

            val call = httpClient.newCall(builder.build())
            activeCall = call

            val accumulated = StringBuilder()

            call.execute().use { response ->
                if (!response.isSuccessful) {
                    val rawErr = response.body?.string().orEmpty()
                    val parsed = runCatching {
                        json.decodeFromString<ErrorResponseDto>(rawErr).error
                    }.getOrNull()
                    throw IOException(parsed ?: "AI service error (HTTP ${response.code}).")
                }

                val source = response.body?.charStream()?.buffered()
                    ?: throw IOException("Empty response stream from server.")

                var line: String?
                while (currentCoroutineContext().isActive) {
                    line = source.readLine() ?: break
                    val trimmed = line.trim()
                    if (!trimmed.startsWith("data:")) continue
                    val data = trimmed.removePrefix("data:").trim()
                    if (data.isEmpty()) continue

                    val event = runCatching { json.decodeFromString<SseEventDto>(data) }.getOrNull()
                        ?: continue

                    when (event.type) {
                        "chunk" -> {
                            val delta = event.text.orEmpty()
                            if (delta.isNotEmpty()) {
                                accumulated.append(delta)
                                onChunk(delta)
                            }
                        }
                        "error" -> {
                            throw IOException(event.error ?: "AI service returned an error.")
                        }
                        "done" -> break
                    }
                }
            }

            activeCall = null
            val resultText = accumulated.toString()
            if (resultText.isBlank()) {
                throw IOException("Received an empty response. Please try again.")
            }
            resultText
        }.also {
            activeCall = null
        }
    }

    suspend fun planPhoneIntent(
        command: String,
        languageCode: String,
        availableApps: List<String> = emptyList()
    ): Result<com.jarvisai.app.data.model.PhoneIntentPlanDto> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = com.jarvisai.app.data.model.PhoneIntentRequestDto(
                command = command.trim().take(2000),
                language = languageCode,
                availableApps = availableApps.take(120)
            )
            val mediaType = "application/json; charset=utf-8".toMediaType()
            val builder = Request.Builder()
                .url("$baseUrl/api/phone/intent")
                .header("Accept", "application/json")
                .header("X-Requested-With", "XMLHttpRequest")
                .header("X-Jarvis-Client", "android")
                .post(json.encodeToString(payload).toRequestBody(mediaType))

            authTokenProvider?.invoke()?.takeIf { it.isNotBlank() }?.let { token ->
                builder.header("Authorization", "Bearer $token")
            }

            val call = httpClient.newCall(builder.build())
            activeCall = call
            call.execute().use { response ->
                val raw = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    val msg = runCatching { json.decodeFromString<ErrorResponseDto>(raw).error }.getOrNull()
                    throw IOException(msg ?: "Intent service error (HTTP ${response.code}).")
                }
                json.decodeFromString<com.jarvisai.app.data.model.PhoneIntentPlanDto>(raw)
            }
        }.also {
            activeCall = null
        }
    }

    suspend fun analyzeScreenFrame(
        imageBase64: String,
        mimeType: String = "image/jpeg",
        question: String?,
        languageCode: String
    ): Result<com.jarvisai.app.data.model.ScreenAnalyzeResponseDto> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = com.jarvisai.app.data.model.ScreenAnalyzeRequestDto(
                imageBase64 = imageBase64,
                mimeType = mimeType,
                question = question?.trim()?.take(600)?.ifBlank { null },
                language = languageCode
            )
            val mediaType = "application/json; charset=utf-8".toMediaType()
            val builder = Request.Builder()
                .url("$baseUrl/api/screen/analyze")
                .header("Accept", "application/json")
                .header("X-Requested-With", "XMLHttpRequest")
                .header("X-Jarvis-Client", "android")
                .post(json.encodeToString(payload).toRequestBody(mediaType))

            authTokenProvider?.invoke()?.takeIf { it.isNotBlank() }?.let { token ->
                builder.header("Authorization", "Bearer $token")
            }

            val call = httpClient.newCall(builder.build())
            activeCall = call
            call.execute().use { response ->
                val raw = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    val msg = runCatching { json.decodeFromString<ErrorResponseDto>(raw).error }.getOrNull()
                    throw IOException(msg ?: "Screen analysis error (HTTP ${response.code}).")
                }
                json.decodeFromString<com.jarvisai.app.data.model.ScreenAnalyzeResponseDto>(raw)
            }
        }.also {
            activeCall = null
        }
    }
}
