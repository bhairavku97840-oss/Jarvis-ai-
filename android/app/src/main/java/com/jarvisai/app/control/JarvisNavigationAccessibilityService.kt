package com.jarvisai.app.control

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import com.jarvisai.app.data.model.ActionResult
import java.lang.ref.WeakReference

/**
 * Strictly opt-in, narrowly scoped AccessibilityService for hands-free navigation.
 *
 * Google Play Accessibility Policy compliance:
 * - Disabled by default; user explicitly enables/disables it in Android Accessibility Settings.
 * - `canRetrieveWindowContent="false"` and `canPerformGestures="false"` in XML config.
 * - Never inspects window trees, passwords, OTPs, keystrokes, or private messages.
 * - Never auto-taps permission dialogs or bypasses Android security controls.
 * - Executes ONLY explicit user-triggered global navigation: Home, Back, and Recent Apps.
 */
class JarvisNavigationAccessibilityService : AccessibilityService() {

    override fun onServiceConnected() {
        super.onServiceConnected()
        instanceRef = WeakReference(this)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Intentionally empty: zero background monitoring or event logging.
    }

    override fun onInterrupt() {
        // Nothing running in background to interrupt.
    }

    override fun onUnbind(intent: android.content.Intent?): Boolean {
        instanceRef = null
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        instanceRef = null
        super.onDestroy()
    }

    companion object {
        @Volatile
        private var instanceRef: WeakReference<JarvisNavigationAccessibilityService>? = null

        fun isRunning(): Boolean = instanceRef?.get() != null

        fun performHome(): ActionResult = runGlobal(GLOBAL_ACTION_HOME, "Home")

        fun performBack(): ActionResult = runGlobal(GLOBAL_ACTION_BACK, "Back")

        fun performRecents(): ActionResult = runGlobal(GLOBAL_ACTION_RECENTS, "Recent Apps")

        private fun runGlobal(action: Int, label: String): ActionResult {
            val service = instanceRef?.get()
                ?: return ActionResult(
                    success = false,
                    message = "Optional JARVIS Navigation Helper is turned off. Enable it voluntarily in Android Accessibility Settings to use $label voice navigation."
                )
            val ok = service.performGlobalAction(action)
            return if (ok) {
                ActionResult(true, "Navigated to $label.")
            } else {
                ActionResult(false, "Android could not perform $label navigation right now.")
            }
        }
    }
}
