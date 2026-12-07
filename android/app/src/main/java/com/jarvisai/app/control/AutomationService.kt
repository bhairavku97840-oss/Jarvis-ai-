package com.jarvisai.app.control

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.AlarmClock
import android.provider.CalendarContract
import com.jarvisai.app.data.model.ActionResult

/**
 * Executes Android-approved automation intents for alarms, timers, calendar events,
 * and turn-by-turn navigation. Never bypasses system UI when user approval is required.
 */
class AutomationService(private val context: Context) {

    fun setAlarm(hour: Int, minute: Int, label: String): ActionResult {
        if (hour !in 0..23 || minute !in 0..59) {
            return ActionResult(false, "Please provide a valid alarm time (00:00–23:59).")
        }
        val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
            putExtra(AlarmClock.EXTRA_HOUR, hour)
            putExtra(AlarmClock.EXTRA_MINUTES, minute)
            if (label.isNotBlank()) putExtra(AlarmClock.EXTRA_MESSAGE, label.take(100))
            putExtra(AlarmClock.EXTRA_SKIP_UI, false)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val formatted = String.format("%02d:%02d", hour, minute)
        return try {
            context.startActivity(intent)
            ActionResult(true, "Opened Clock to set alarm for $formatted${if (label.isNotBlank()) " ($label)" else ""}.")
        } catch (_: ActivityNotFoundException) {
            ActionResult(false, "No Clock app found to set an alarm.")
        }
    }

    fun setTimer(durationSeconds: Int, label: String): ActionResult {
        if (durationSeconds <= 0 || durationSeconds > 86_400) {
            return ActionResult(false, "Timer duration must be between 1 second and 24 hours.")
        }
        val intent = Intent(AlarmClock.ACTION_SET_TIMER).apply {
            putExtra(AlarmClock.EXTRA_LENGTH, durationSeconds)
            if (label.isNotBlank()) putExtra(AlarmClock.EXTRA_MESSAGE, label.take(100))
            putExtra(AlarmClock.EXTRA_SKIP_UI, false)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            context.startActivity(intent)
            ActionResult(true, "Opened Clock to start a ${formatDuration(durationSeconds)} timer.")
        } catch (_: ActivityNotFoundException) {
            ActionResult(false, "No Clock app found to set a timer.")
        }
    }

    fun createCalendarEvent(title: String, description: String = "", startTimeMs: Long? = null): ActionResult {
        val cleanTitle = title.trim().take(140)
        if (cleanTitle.isEmpty()) {
            return ActionResult(false, "Please provide a title for the calendar event.")
        }
        val begin = startTimeMs ?: (System.currentTimeMillis() + 60 * 60 * 1000L)
        val intent = Intent(Intent.ACTION_INSERT).apply {
            data = CalendarContract.Events.CONTENT_URI
            putExtra(CalendarContract.Events.TITLE, cleanTitle)
            if (description.isNotBlank()) {
                putExtra(CalendarContract.Events.DESCRIPTION, description.take(500))
            }
            putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, begin)
            putExtra(CalendarContract.EXTRA_EVENT_END_TIME, begin + 60 * 60 * 1000L)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            context.startActivity(intent)
            ActionResult(true, "Opened Calendar to review and save \"$cleanTitle\".")
        } catch (_: ActivityNotFoundException) {
            ActionResult(false, "No Calendar app is installed on this device.")
        }
    }

    fun openNavigation(destination: String): ActionResult {
        val clean = destination.trim().take(160)
        if (clean.isEmpty()) {
            return ActionResult(false, "Please specify a destination to navigate to.")
        }
        val navIntent = Intent(
            Intent.ACTION_VIEW,
            Uri.parse("google.navigation:q=${Uri.encode(clean)}")
        ).apply {
            setPackage("com.google.android.apps.maps")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(navIntent)
            return ActionResult(true, "Started navigation directions to \"$clean\" in Google Maps.")
        } catch (_: ActivityNotFoundException) {
            // Try generic geo: intent next
        }

        val geoIntent = Intent(
            Intent.ACTION_VIEW,
            Uri.parse("geo:0,0?q=${Uri.encode(clean)}")
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            context.startActivity(geoIntent)
            return ActionResult(true, "Opened maps app for \"$clean\".")
        } catch (_: ActivityNotFoundException) {
            // Fallback to HTTPS browser maps search
        }

        val webIntent = Intent(
            Intent.ACTION_VIEW,
            Uri.parse("https://www.google.com/maps/search/?api=1&query=${Uri.encode(clean)}")
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            context.startActivity(webIntent)
            ActionResult(true, "Opened web maps search for \"$clean\".")
        } catch (_: ActivityNotFoundException) {
            ActionResult(false, "No Maps or Browser app found for navigation.")
        }
    }

    private fun formatDuration(totalSec: Int): String {
        val h = totalSec / 3600
        val m = (totalSec % 3600) / 60
        val s = totalSec % 60
        return buildString {
            if (h > 0) append("${h}h ")
            if (m > 0) append("${m}m ")
            if (s > 0 || isEmpty()) append("${s}s")
        }.trim()
    }
}
