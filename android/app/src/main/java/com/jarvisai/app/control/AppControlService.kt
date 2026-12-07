package com.jarvisai.app.control

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.provider.Settings
import com.jarvisai.app.data.model.ActionResult
import com.jarvisai.app.data.model.InstalledAppInfo

/**
 * Launches installed applications and standard device utilities exclusively through
 * Android-approved launcher and implicit intents.
 */
class AppControlService(private val context: Context) {

    private val commonAliases: Map<String, List<String>> = mapOf(
        "youtube" to listOf("com.google.android.youtube"),
        "यूट्यूब" to listOf("com.google.android.youtube"),
        "whatsapp" to listOf("com.whatsapp", "com.whatsapp.w4b"),
        "व्हाट्सएप" to listOf("com.whatsapp", "com.whatsapp.w4b"),
        "maps" to listOf("com.google.android.apps.maps"),
        "google maps" to listOf("com.google.android.apps.maps"),
        "मैप्स" to listOf("com.google.android.apps.maps"),
        "chrome" to listOf("com.android.chrome", "com.chrome.beta", "com.chrome.dev"),
        "google chrome" to listOf("com.android.chrome", "com.chrome.beta", "com.chrome.dev"),
        "chrome browser" to listOf("com.android.chrome", "com.chrome.beta", "com.chrome.dev"),
        "क्रोम" to listOf("com.android.chrome", "com.chrome.beta", "com.chrome.dev"),
        "गूगल क्रोम" to listOf("com.android.chrome", "com.chrome.beta", "com.chrome.dev"),
        "calculator" to listOf("com.google.android.calculator", "com.android.calculator2"),
        "कैलकुलेटर" to listOf("com.google.android.calculator", "com.android.calculator2"),
        "gmail" to listOf("com.google.android.gm"),
        "photos" to listOf("com.google.android.apps.photos"),
        "clock" to listOf("com.google.android.deskclock"),
        "calendar" to listOf("com.google.android.calendar")
    )

    fun listInstalledLauncherApps(): List<InstalledAppInfo> {
        val pm = context.packageManager
        val mainIntent = Intent(Intent.ACTION_MAIN, null).addCategory(Intent.CATEGORY_LAUNCHER)
        val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.queryIntentActivities(mainIntent, PackageManager.ResolveInfoFlags.of(0L))
        } else {
            @Suppress("DEPRECATION")
            pm.queryIntentActivities(mainIntent, 0)
        }
        return resolved
            .mapNotNull { info ->
                val pkg = info.activityInfo?.packageName ?: return@mapNotNull null
                if (pkg == context.packageName) return@mapNotNull null
                val label = info.loadLabel(pm)?.toString()?.trim().orEmpty().ifBlank { pkg }
                InstalledAppInfo(label = label, packageName = pkg)
            }
            .distinctBy { it.packageName }
            .sortedBy { it.label.lowercase() }
    }

    fun searchInstalledApps(query: String): List<InstalledAppInfo> {
        val clean = query.trim().lowercase()
        val all = listInstalledLauncherApps()
        if (clean.isEmpty()) return all
        return all.filter {
            it.label.lowercase().contains(clean) || it.packageName.lowercase().contains(clean)
        }
    }

    fun launchAppByPackage(packageName: String, displayLabel: String? = null): ActionResult {
        val launchIntent = context.packageManager.getLaunchIntentForPackage(packageName)
            ?: return ActionResult(
                success = false,
                message = "App not found or cannot be launched: ${displayLabel ?: packageName}"
            )
        return startSafeActivity(
            intent = launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            successMsg = "Opened ${displayLabel ?: packageName}."
        )
    }

    fun launchAppByName(rawName: String): ActionResult {
        val query = rawName.trim().lowercase()
        if (query.isEmpty()) {
            return ActionResult(false, "Please specify an application name.")
        }

        // Standard built-in targets first
        when (query) {
            "camera", "कैमरा" -> return openCamera()
            "gallery", "गैलरी", "photos", "फोटो" -> return openGallery()
            "calculator", "कैलकुलेटर" -> return openCalculator()
            "chrome", "google chrome", "chrome browser", "क्रोम", "गूगल क्रोम" -> return openChrome()
            "browser", "ब्राउज़र", "internet" -> return openBrowser("")
            "settings", "सेटिंग्स" -> return startSafeActivity(
                Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                "Opened Android Settings."
            )
        }

        // Known package aliases (e.g., YouTube, WhatsApp)
        commonAliases[query]?.forEach { pkg ->
            val intent = context.packageManager.getLaunchIntentForPackage(pkg)
            if (intent != null) {
                return startSafeActivity(
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                    "Opened $rawName."
                )
            }
        }

        // Search installed launcher apps (exact match preferred over substring)
        val installed = listInstalledLauncherApps()
        val exact = installed.firstOrNull { it.label.equals(rawName.trim(), ignoreCase = true) }
        val partial = exact ?: installed.firstOrNull {
            it.label.lowercase().contains(query) || it.packageName.lowercase().contains(query)
        }

        return if (partial != null) {
            launchAppByPackage(partial.packageName, partial.label)
        } else {
            ActionResult(
                success = false,
                message = "\"$rawName\" is not installed or is not visible as a launcher app."
            )
        }
    }

    fun openCamera(): ActionResult {
        val intent = Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return startSafeActivity(intent, "Opened Camera.")
    }

    fun openGallery(): ActionResult {
        val galleryIntent = Intent(Intent.ACTION_VIEW).apply {
            type = "image/*"
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val primary = startSafeActivity(galleryIntent, "Opened Gallery.")
        if (primary.success) return primary

        val fallback = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_APP_GALLERY)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return startSafeActivity(fallback, "Opened Gallery.")
    }

    fun openCalculator(): ActionResult {
        val catIntent = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_APP_CALCULATOR)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val res = startSafeActivity(catIntent, "Opened Calculator.")
        if (res.success) return res

        commonAliases["calculator"]?.forEach { pkg ->
            val launch = context.packageManager.getLaunchIntentForPackage(pkg)
            if (launch != null) {
                return startSafeActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), "Opened Calculator.")
            }
        }
        return ActionResult(false, "No Calculator app was found on this device.")
    }

    /**
     * Launches Google Chrome directly when installed (Stable, Beta, or Dev), optionally opening
     * a validated http/https URL or Google search query. Falls back to the default browser.
     */
    fun openChrome(rawUrl: String = ""): ActionResult {
        val chromePackages = listOf("com.android.chrome", "com.chrome.beta", "com.chrome.dev")
        val trimmed = rawUrl.trim()

        if (trimmed.isEmpty()) {
            chromePackages.forEach { pkg ->
                val launch = context.packageManager.getLaunchIntentForPackage(pkg)
                if (launch != null) {
                    val res = startSafeActivity(
                        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                        "Opened Google Chrome."
                    )
                    if (res.success) return res
                }
            }
            return openBrowser("")
        }

        val targetUrl = when {
            trimmed.startsWith("https://", ignoreCase = true) ||
                trimmed.startsWith("http://", ignoreCase = true) -> trimmed
            else -> "https://www.google.com/search?q=${Uri.encode(trimmed)}"
        }

        val uri = Uri.parse(targetUrl)
        val scheme = uri.scheme?.lowercase()
        if (scheme != "http" && scheme != "https") {
            return ActionResult(false, "Blocked unsupported URL scheme.")
        }

        chromePackages.forEach { pkg ->
            val intent = Intent(Intent.ACTION_VIEW, uri)
                .setPackage(pkg)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            val res = startSafeActivity(intent, "Opened in Chrome: $targetUrl")
            if (res.success) return res
        }

        return openBrowser(targetUrl)
    }

    /**
     * Opens a web URL in the user's default browser. Strictly allows only http:// and https://
     * schemes to block javascript:, file:, content:, or intent: URI abuse.
     */
    fun openBrowser(rawUrl: String): ActionResult {
        val trimmed = rawUrl.trim()
        val targetUrl = when {
            trimmed.isEmpty() -> "https://www.google.com"
            trimmed.startsWith("https://", ignoreCase = true) ||
                trimmed.startsWith("http://", ignoreCase = true) -> trimmed
            else -> "https://www.google.com/search?q=${Uri.encode(trimmed)}"
        }

        val uri = Uri.parse(targetUrl)
        val scheme = uri.scheme?.lowercase()
        if (scheme != "http" && scheme != "https") {
            return ActionResult(false, "Blocked unsupported URL scheme.")
        }

        val intent = Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return startSafeActivity(intent, "Opened browser: $targetUrl")
    }

    private fun startSafeActivity(intent: Intent, successMsg: String): ActionResult {
        return try {
            context.startActivity(intent)
            ActionResult(true, successMsg)
        } catch (_: ActivityNotFoundException) {
            ActionResult(false, "No compatible app is installed to handle this action.")
        } catch (err: SecurityException) {
            ActionResult(false, "Android blocked launching this activity: ${err.message ?: "permission required"}")
        } catch (err: Exception) {
            ActionResult(false, "Could not launch app: ${err.message ?: "unknown error"}")
        }
    }
}
