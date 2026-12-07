package com.jarvisai.app.control

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.provider.Settings
import com.jarvisai.app.data.model.ActionResult
import com.jarvisai.app.data.model.DeviceStatusSnapshot

/**
 * Reads live device battery and connectivity state using official Android APIs
 * and opens system settings panels/screens.
 * Honestly notes that modern Android restricts third-party apps from silently toggling
 * Wi-Fi, Bluetooth, or Location without user interaction.
 */
class DeviceSettingsService(private val context: Context) {

    fun readDeviceStatus(callStateLabel: String): DeviceStatusSnapshot {
        val batteryIntent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = batteryIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = batteryIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
        val batteryPercent = if (level >= 0 && scale > 0) ((level * 100f) / scale).toInt() else -1

        val status = batteryIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL
        val plugged = batteryIntent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
        val chargeSource = when {
            status == BatteryManager.BATTERY_STATUS_FULL -> "Full"
            plugged == BatteryManager.BATTERY_PLUGGED_AC -> "AC Charger"
            plugged == BatteryManager.BATTERY_PLUGGED_USB -> "USB"
            plugged == BatteryManager.BATTERY_PLUGGED_WIRELESS -> "Wireless"
            isCharging -> "Charging"
            else -> "Discharging"
        }

        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        val activeNetwork = cm?.activeNetwork
        val caps = if (activeNetwork != null) cm.getNetworkCapabilities(activeNetwork) else null
        val isOnline = caps != null &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        val transportLabel = when {
            caps == null || !isOnline -> "Offline"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "Mobile Data"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "Ethernet"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> "VPN"
            else -> "Connected"
        }
        val isMetered = cm?.isActiveNetworkMetered ?: false

        return DeviceStatusSnapshot(
            batteryPercent = batteryPercent,
            isCharging = isCharging,
            chargeSource = chargeSource,
            isOnline = isOnline,
            networkType = transportLabel,
            isMeteredNetwork = isMetered,
            accessibilityEnabled = JarvisNavigationAccessibilityService.isRunning(),
            callStateLabel = callStateLabel,
            androidVersionLabel = "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})"
        )
    }

    fun openSettingsTarget(target: String): ActionResult {
        val clean = target.trim().lowercase()
        val (intent, label) = when (clean) {
            "wifi", "wi-fi", "internet", "वाई-फाई" -> {
                val i = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    Intent(Settings.Panel.ACTION_INTERNET_CONNECTIVITY)
                } else {
                    Intent(Settings.ACTION_WIFI_SETTINGS)
                }
                i to "Wi-Fi & Internet settings (Android requires manual toggle)"
            }
            "bluetooth", "ब्लूटूथ" ->
                Intent(Settings.ACTION_BLUETOOTH_SETTINGS) to "Bluetooth settings (manual toggle required)"
            "location", "gps", "लोकेशन" ->
                Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS) to "Location settings (manual toggle required)"
            "display", "brightness", "डिस्प्ले" ->
                Intent(Settings.ACTION_DISPLAY_SETTINGS) to "Display settings"
            "sound", "volume", "आवाज़" -> {
                val i = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    Intent(Settings.Panel.ACTION_VOLUME)
                } else {
                    Intent(Settings.ACTION_SOUND_SETTINGS)
                }
                i to "Sound & Volume settings"
            }
            "battery", "बैटरी" ->
                Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS) to "Battery settings"
            "accessibility", "एक्सेसिबिलिटी" ->
                Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS) to "Accessibility settings (enable JARVIS Navigation Helper voluntarily)"
            "app", "permissions" ->
                Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    android.net.Uri.fromParts("package", context.packageName, null)
                ) to "JARVIS AI app permissions"
            else -> Intent(Settings.ACTION_SETTINGS) to "Android Settings"
        }

        return try {
            context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            ActionResult(true, "Opened $label.")
        } catch (_: ActivityNotFoundException) {
            // Fallback for Settings.Panel on OEMs that only expose full Wifi settings
            if (clean == "wifi" || clean == "wi-fi" || clean == "internet") {
                return try {
                    context.startActivity(Intent(Settings.ACTION_WIFI_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    ActionResult(true, "Opened Wi-Fi settings.")
                } catch (_: Exception) {
                    ActionResult(false, "Unable to open Wi-Fi settings on this device.")
                }
            }
            ActionResult(false, "This settings screen is not available on your device.")
        }
    }
}
