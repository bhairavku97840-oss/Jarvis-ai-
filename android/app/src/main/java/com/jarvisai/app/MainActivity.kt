package com.jarvisai.app

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.jarvisai.app.control.JarvisQuickTileService
import com.jarvisai.app.ui.JarvisAppRoot
import com.jarvisai.app.viewmodel.JarvisViewModel

/**
 * Extends FragmentActivity to support native Android BiometricPrompt + Device Credential
 * authentication before sensitive phone-control actions.
 */
class MainActivity : FragmentActivity() {

    private val viewModel: JarvisViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)

        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )

        handleLaunchIntent(intent)

        // Respect Android privacy & battery restrictions: auto-mute microphone on background
        lifecycle.addObserver(
            LifecycleEventObserver { _, event ->
                if (event == Lifecycle.Event.ON_STOP) {
                    viewModel.onAppBackgrounded()
                } else if (event == Lifecycle.Event.ON_START) {
                    viewModel.refreshServerStatus()
                    viewModel.refreshDeviceStatus()
                }
            }
        )

        setContent {
            JarvisAppRoot(
                activity = this,
                viewModel = viewModel
            )
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleLaunchIntent(intent)
    }

    private fun handleLaunchIntent(intent: Intent?) {
        val action = intent?.action ?: return
        if (action == JarvisQuickTileService.ACTION_WAKE_JARVIS || action == Intent.ACTION_ASSIST) {
            viewModel.requestWakeToControlHub()
        }
    }
}
