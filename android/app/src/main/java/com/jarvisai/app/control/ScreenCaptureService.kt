package com.jarvisai.app.control

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Base64
import android.util.DisplayMetrics
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import com.jarvisai.app.MainActivity
import com.jarvisai.app.R
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import java.io.ByteArrayOutputStream
import java.util.concurrent.atomic.AtomicBoolean

sealed class ScreenCaptureEvent {
    data class Captured(val jpegBase64: String, val width: Int, val height: Int, val byteSize: Int) : ScreenCaptureEvent()
    data class Failed(val message: String) : ScreenCaptureEvent()
    data object Cancelled : ScreenCaptureEvent()
}

/**
 * Foreground service that captures ONE single user-consented screen frame using
 * Android MediaProjection, emits the JPEG bytes, and IMMEDIATELY shuts down.
 *
 * Privacy guarantees:
 * - Visible foreground notification is always displayed while active.
 * - Requires fresh user approval from the Android MediaProjection consent dialog.
 * - Android OS automatically blacks out FLAG_SECURE windows (banking, password managers, incognito).
 * - Never records continuously or runs silently in the background.
 */
class ScreenCaptureService : Service() {

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private val finished = AtomicBoolean(false)

    private val projectionCallback = object : MediaProjection.Callback() {
        override fun onStop() {
            cleanupAndStop(emitCancelled = true)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent == null || intent.action == ACTION_STOP) {
            cleanupAndStop(emitCancelled = true)
            return START_NOT_STICKY
        }

        val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED)
        val resultData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(EXTRA_RESULT_DATA)
        }

        if (resultCode != Activity.RESULT_OK || resultData == null) {
            _events.tryEmit(ScreenCaptureEvent.Failed("Screen capture consent was declined."))
            stopSelf()
            return START_NOT_STICKY
        }

        ensureNotificationChannel()
        val notification = buildNotification()
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        } catch (err: Exception) {
            _events.tryEmit(ScreenCaptureEvent.Failed("Unable to start foreground screen capture: ${err.message}"))
            stopSelf()
            return START_NOT_STICKY
        }

        // Wait briefly so the Android consent dialog fully fades before taking 1 frame
        mainHandler.postDelayed({
            captureSingleFrame(resultCode, resultData)
        }, 450L)

        // Safety timeout so service NEVER lingers
        mainHandler.postDelayed({
            if (finished.compareAndSet(false, true)) {
                _events.tryEmit(ScreenCaptureEvent.Failed("Timed out waiting for a screen frame."))
                releaseResources()
                stopSelf()
            }
        }, 6000L)

        return START_NOT_STICKY
    }

    private fun captureSingleFrame(resultCode: Int, resultData: Intent) {
        if (finished.get()) return
        try {
            val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            val projection = mgr.getMediaProjection(resultCode, resultData)
                ?: throw IllegalStateException("MediaProjection session could not be created.")
            mediaProjection = projection
            projection.registerCallback(projectionCallback, mainHandler)

            val (rawW, rawH, density) = resolveScreenMetrics()
            val maxDim = 1080
            val scale = minOf(1f, maxDim.toFloat() / maxOf(rawW, rawH).toFloat())
            val width = maxOf(2, (rawW * scale).toInt())
            val height = maxOf(2, (rawH * scale).toInt())

            val reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
            imageReader = reader

            reader.setOnImageAvailableListener({ r ->
                val image = runCatching { r.acquireLatestImage() }.getOrNull() ?: return@setOnImageAvailableListener
                if (!finished.compareAndSet(false, true)) {
                    image.close()
                    return@setOnImageAvailableListener
                }
                try {
                    val plane = image.planes[0]
                    val buffer = plane.buffer
                    val pixelStride = plane.pixelStride
                    val rowStride = plane.rowStride
                    val rowPadding = rowStride - pixelStride * width
                    val paddedBitmap = Bitmap.createBitmap(
                        width + rowPadding / pixelStride,
                        height,
                        Bitmap.Config.ARGB_8888
                    )
                    paddedBitmap.copyPixelsFromBuffer(buffer)
                    val cropped = Bitmap.createBitmap(paddedBitmap, 0, 0, width, height)
                    if (paddedBitmap != cropped) paddedBitmap.recycle()

                    val out = ByteArrayOutputStream()
                    cropped.compress(Bitmap.CompressFormat.JPEG, 76, out)
                    cropped.recycle()
                    val jpegBytes = out.toByteArray()
                    val b64 = Base64.encodeToString(jpegBytes, Base64.NO_WRAP)

                    _events.tryEmit(
                        ScreenCaptureEvent.Captured(
                            jpegBase64 = b64,
                            width = width,
                            height = height,
                            byteSize = jpegBytes.size
                        )
                    )
                } catch (err: Exception) {
                    _events.tryEmit(ScreenCaptureEvent.Failed("Failed to encode frame: ${err.message}"))
                } finally {
                    image.close()
                    releaseResources()
                    stopSelf()
                }
            }, mainHandler)

            virtualDisplay = projection.createVirtualDisplay(
                "JarvisSingleFrame",
                width,
                height,
                density,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                reader.surface,
                null,
                mainHandler
            )
        } catch (err: Exception) {
            if (finished.compareAndSet(false, true)) {
                _events.tryEmit(ScreenCaptureEvent.Failed("Screen capture failed: ${err.message}"))
                releaseResources()
                stopSelf()
            }
        }
    }

    private fun resolveScreenMetrics(): Triple<Int, Int, Int> {
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val density = resources.displayMetrics.densityDpi
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bounds = wm.currentWindowMetrics.bounds
            Triple(bounds.width().coerceAtLeast(360), bounds.height().coerceAtLeast(640), density)
        } else {
            val dm = DisplayMetrics()
            @Suppress("DEPRECATION")
            wm.defaultDisplay.getRealMetrics(dm)
            Triple(dm.widthPixels.coerceAtLeast(360), dm.heightPixels.coerceAtLeast(640), dm.densityDpi)
        }
    }

    private fun ensureNotificationChannel() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.screen_capture_channel_name),
            NotificationManager.IMPORTANCE_LOW
        )
        nm.createNotificationChannel(channel)
    }

    private fun buildNotification(): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val stopIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, ScreenCaptureService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(getString(R.string.screen_capture_notification_title))
            .setContentText(getString(R.string.screen_capture_notification_body))
            .setOngoing(true)
            .setContentIntent(openIntent)
            .addAction(0, "STOP", stopIntent)
            .build()
    }

    private fun cleanupAndStop(emitCancelled: Boolean) {
        if (finished.compareAndSet(false, true) && emitCancelled) {
            _events.tryEmit(ScreenCaptureEvent.Cancelled)
        }
        releaseResources()
        stopSelf()
    }

    private fun releaseResources() {
        mainHandler.removeCallbacksAndMessages(null)
        runCatching { virtualDisplay?.release() }
        virtualDisplay = null
        runCatching {
            imageReader?.setOnImageAvailableListener(null, null)
            imageReader?.close()
        }
        imageReader = null
        runCatching {
            mediaProjection?.unregisterCallback(projectionCallback)
            mediaProjection?.stop()
        }
        mediaProjection = null
        runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
    }

    override fun onDestroy() {
        releaseResources()
        super.onDestroy()
    }

    companion object {
        private const val CHANNEL_ID = "jarvis_screen_assistant"
        private const val NOTIFICATION_ID = 4201
        private const val ACTION_CAPTURE = "com.jarvisai.app.action.CAPTURE_SINGLE_FRAME"
        private const val ACTION_STOP = "com.jarvisai.app.action.STOP_CAPTURE"
        private const val EXTRA_RESULT_CODE = "extra_result_code"
        private const val EXTRA_RESULT_DATA = "extra_result_data"

        private val _events = MutableSharedFlow<ScreenCaptureEvent>(extraBufferCapacity = 4)
        val events: SharedFlow<ScreenCaptureEvent> = _events.asSharedFlow()

        fun startSingleFrameCapture(context: Context, resultCode: Int, data: Intent) {
            val intent = Intent(context, ScreenCaptureService::class.java).apply {
                action = ACTION_CAPTURE
                putExtra(EXTRA_RESULT_CODE, resultCode)
                putExtra(EXTRA_RESULT_DATA, data)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun emergencyStop(context: Context) {
            runCatching {
                context.stopService(Intent(context, ScreenCaptureService::class.java))
            }
        }
    }
}
