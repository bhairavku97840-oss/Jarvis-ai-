package com.jarvisai.app.control

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.ContactsContract
import android.telephony.TelephonyManager
import androidx.core.content.ContextCompat
import com.jarvisai.app.data.model.ActionResult
import com.jarvisai.app.data.model.ContactEntry

/**
 * Permission-aware contacts search and call helper.
 * NEVER places a call silently: callers must show an explicit confirmation card
 * (and optional BiometricPrompt gate) before invoking [placeConfirmedCall].
 */
class ContactCallService(private val context: Context) {

    fun hasReadContactsPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CONTACTS) ==
            PackageManager.PERMISSION_GRANTED

    fun hasCallPhonePermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.CALL_PHONE) ==
            PackageManager.PERMISSION_GRANTED

    fun hasPhoneStatePermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.READ_PHONE_STATE) ==
            PackageManager.PERMISSION_GRANTED

    fun sanitizePhoneNumber(raw: String): String =
        raw.replace(Regex("[^0-9+*#()-]"), "").trim().take(32)

    fun searchContacts(query: String, limit: Int = 25): Result<List<ContactEntry>> {
        if (!hasReadContactsPermission()) {
            return Result.failure(SecurityException("Contacts permission (READ_CONTACTS) is required."))
        }
        val clean = query.trim()
        return runCatching {
            val results = mutableListOf<ContactEntry>()
            val seen = mutableSetOf<String>()
            val projection = arrayOf(
                ContactsContract.CommonDataKinds.Phone._ID,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME_PRIMARY,
                ContactsContract.CommonDataKinds.Phone.NUMBER
            )
            val selection = if (clean.isNotEmpty()) {
                "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME_PRIMARY} LIKE ? OR ${ContactsContract.CommonDataKinds.Phone.NUMBER} LIKE ?"
            } else null
            val selectionArgs = if (clean.isNotEmpty()) {
                arrayOf("%$clean%", "%$clean%")
            } else null

            context.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                projection,
                selection,
                selectionArgs,
                "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME_PRIMARY} ASC"
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone._ID)
                val nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME_PRIMARY)
                val numIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER)
                while (cursor.moveToNext() && results.size < limit) {
                    val name = if (nameIdx >= 0) cursor.getString(nameIdx)?.trim().orEmpty() else ""
                    val num = if (numIdx >= 0) cursor.getString(numIdx)?.trim().orEmpty() else ""
                    val normalized = num.replace(Regex("\\s+"), "")
                    if (name.isNotEmpty() && normalized.isNotEmpty() && seen.add("$name|$normalized")) {
                        val id = if (idIdx >= 0) cursor.getString(idIdx).orEmpty() else "$name|$normalized"
                        results.add(ContactEntry(id = id, displayName = name, phoneNumber = num))
                    }
                }
            }
            results
        }
    }

    /**
     * Opens the system Phone dialer pre-filled with the number. Does not place a call directly.
     */
    fun openDialer(rawNumber: String): ActionResult {
        val number = sanitizePhoneNumber(rawNumber)
        val uri = if (number.isNotEmpty()) Uri.parse("tel:${Uri.encode(number)}") else Uri.parse("tel:")
        val intent = Intent(Intent.ACTION_DIAL, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            context.startActivity(intent)
            ActionResult(
                success = true,
                message = if (number.isNotEmpty()) "Opened dialer with $number." else "Opened Phone dialer."
            )
        } catch (_: ActivityNotFoundException) {
            ActionResult(false, "No Phone dialer app is available on this device.")
        }
    }

    /**
     * Places a call ONLY after explicit user confirmation.
     * Falls back honestly to ACTION_DIAL if CALL_PHONE runtime permission has not been granted.
     */
    fun placeConfirmedCall(rawNumber: String, displayName: String? = null): ActionResult {
        val number = sanitizePhoneNumber(rawNumber)
        if (number.isEmpty()) {
            return ActionResult(false, "A valid phone number is required.")
        }
        if (!hasCallPhonePermission()) {
            val dialResult = openDialer(number)
            return dialResult.copy(
                message = if (dialResult.success) {
                    "CALL_PHONE permission not granted — opened dialer with ${displayName ?: number} so you can tap Call."
                } else dialResult.message
            )
        }
        return try {
            val intent = Intent(Intent.ACTION_CALL, Uri.parse("tel:${Uri.encode(number)}"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            ActionResult(true, "Calling ${displayName ?: number} (user confirmed).")
        } catch (_: SecurityException) {
            openDialer(number)
        } catch (_: ActivityNotFoundException) {
            ActionResult(false, "No calling app is available on this device.")
        }
    }

    /**
     * Returns high-level call state ONLY if READ_PHONE_STATE is explicitly granted.
     */
    @SuppressLint("MissingPermission")
    fun getAuthorizedCallStatus(): String {
        if (!hasPhoneStatePermission()) {
            return "Restricted (grant Phone State permission to view call status)"
        }
        val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
            ?: return "Telephony unavailable"
        val state = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                tm.callStateForSubscription
            } else {
                @Suppress("DEPRECATION")
                tm.callState
            }
        } catch (_: SecurityException) {
            return "Permission required"
        }
        return when (state) {
            TelephonyManager.CALL_STATE_IDLE -> "Idle (no active call)"
            TelephonyManager.CALL_STATE_RINGING -> "Incoming call ringing"
            TelephonyManager.CALL_STATE_OFFHOOK -> "Call in progress"
            else -> "Unknown"
        }
    }
}
