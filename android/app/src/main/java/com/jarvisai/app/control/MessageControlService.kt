package com.jarvisai.app.control

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import com.jarvisai.app.data.model.ActionResult

/**
 * Prepares SMS drafts and Android Sharesheet dispatches with full user visibility.
 * Intentionally does NOT send SMS silently in the background and NEVER reads private
 * messages from SMS or third-party messaging apps.
 */
class MessageControlService(private val context: Context) {

    fun openConfirmedSmsDraft(recipientNumber: String, messageBody: String): ActionResult {
        val cleanNumber = recipientNumber.replace(Regex("[^0-9+*#()-]"), "").trim().take(32)
        val cleanBody = messageBody.trim().take(1200)
        if (cleanNumber.isEmpty() && cleanBody.isEmpty()) {
            return ActionResult(false, "Please enter a recipient number or message text.")
        }
        val uri = Uri.parse("smsto:${Uri.encode(cleanNumber)}")
        val intent = Intent(Intent.ACTION_SENDTO, uri).apply {
            putExtra("sms_body", cleanBody)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            context.startActivity(intent)
            ActionResult(
                success = true,
                message = "Opened your SMS app with the draft for ${cleanNumber.ifEmpty { "recipient" }}. Tap Send inside your messaging app."
            )
        } catch (_: ActivityNotFoundException) {
            ActionResult(false, "No SMS messaging app is installed on this device.")
        }
    }

    fun shareTextViaSharesheet(text: String, title: String = "Share via JARVIS AI"): ActionResult {
        val clean = text.trim().take(4000)
        if (clean.isEmpty()) {
            return ActionResult(false, "Nothing to share — text is empty.")
        }
        val sendIntent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, clean)
        }
        val chooser = Intent.createChooser(sendIntent, title)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            context.startActivity(chooser)
            ActionResult(true, "Opened Android Sharesheet.")
        } catch (_: ActivityNotFoundException) {
            ActionResult(false, "No compatible sharing app found.")
        }
    }
}
