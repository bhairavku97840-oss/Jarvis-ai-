package com.jarvisai.app.data.remote

import com.jarvisai.app.BuildConfig
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * OkHttp WebSocket client bridging real-time audio with the shared backend `/api/live` route.
 */
class GeminiLiveSocketClient(
    private val baseUrl: String = BuildConfig.BACKEND_BASE_URL
) {
    interface Listener {
        fun onReady()
        fun onAudioChunk(base64Pcm24k: String)
        fun onInputTranscript(text: String)
        fun onOutputTranscript(text: String)
        fun onInterrupted()
        fun onTurnComplete()
        fun onClosed(reason: String)
        fun onError(message: String)
    }

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS) // Required for persistent WebSockets
        .pingInterval(25, TimeUnit.SECONDS)
        .build()

    @Volatile
    private var webSocket: WebSocket? = null

    fun connect(
        languageCode: String,
        voiceName: String,
        displayName: String?,
        bearerToken: String?,
        listener: Listener
    ) {
        disconnect()

        val wsBase = when {
            baseUrl.startsWith("https://") -> "wss://" + baseUrl.removePrefix("https://")
            baseUrl.startsWith("http://") -> "ws://" + baseUrl.removePrefix("http://")
            else -> baseUrl
        }

        val httpEquivalent = baseUrl.toHttpUrlOrNull()
        val urlBuilder = httpEquivalent?.newBuilder()
            ?.addPathSegment("api")
            ?.addPathSegment("live")
            ?.addQueryParameter("lang", languageCode)
            ?.addQueryParameter("voice", voiceName)
            ?.apply {
                if (!displayName.isNullOrBlank() && displayName != "Guest User") {
                    addQueryParameter("name", displayName.take(60))
                }
            }

        val fullUrl = urlBuilder?.build()?.toString()
            ?.replaceFirst("https://", "wss://")
            ?.replaceFirst("http://", "ws://")
            ?: "$wsBase/api/live?lang=$languageCode&voice=$voiceName"

        val requestBuilder = Request.Builder()
            .url(fullUrl)
            .header("X-Jarvis-Client", "android")

        if (!bearerToken.isNullOrBlank()) {
            requestBuilder.header("Authorization", "Bearer $bearerToken")
        }

        webSocket = client.newWebSocket(requestBuilder.build(), object : WebSocketListener() {
            override fun onMessage(ws: WebSocket, text: String) {
                val obj = runCatching { JSONObject(text) }.getOrNull() ?: return
                when (obj.optString("type")) {
                    "ready" -> listener.onReady()
                    "audio" -> {
                        val data = obj.optString("data")
                        if (data.isNotEmpty()) listener.onAudioChunk(data)
                    }
                    "inputTranscript" -> {
                        val t = obj.optString("text")
                        if (t.isNotEmpty()) listener.onInputTranscript(t)
                    }
                    "outputTranscript" -> {
                        val t = obj.optString("text")
                        if (t.isNotEmpty()) listener.onOutputTranscript(t)
                    }
                    "interrupted" -> listener.onInterrupted()
                    "turnComplete" -> listener.onTurnComplete()
                    "error" -> listener.onError(
                        obj.optString("error").ifBlank { "Live voice session error." }
                    )
                    "closed" -> listener.onClosed("Session ended by server.")
                }
            }

            override fun onClosing(ws: WebSocket, code: Int, reason: String) {
                ws.close(1000, null)
            }

            override fun onClosed(ws: WebSocket, code: Int, reason: String) {
                if (webSocket === ws) {
                    webSocket = null
                    if (code != 1000 && code != 1005) {
                        listener.onError("Voice connection closed unexpectedly ($code).")
                    } else {
                        listener.onClosed(reason)
                    }
                }
            }

            override fun onFailure(ws: WebSocket, t: Throwable, response: Response?) {
                if (webSocket === ws) {
                    webSocket = null
                    val codeNote = response?.code?.let { " (HTTP $it)" }.orEmpty()
                    listener.onError("Unable to reach live voice server$codeNote. Check backend URL & network.")
                }
            }
        })
    }

    fun sendPcm16k(base64: String) {
        val json = JSONObject()
            .put("type", "audio")
            .put("data", base64)
            .toString()
        webSocket?.send(json)
    }

    fun sendAudioStreamEnd() {
        webSocket?.send("""{"type":"audioStreamEnd"}""")
    }

    fun disconnect() {
        val ws = webSocket
        webSocket = null
        ws?.close(1000, "Ended by user")
    }
}
