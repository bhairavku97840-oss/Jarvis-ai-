package com.jarvisai.app

import com.jarvisai.app.data.model.PendingConfirmation
import com.jarvisai.app.data.model.PhoneIntentPlanDto
import com.jarvisai.app.data.model.SafFileItem
import com.jarvisai.app.data.model.SupportedLanguages
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PhoneModelsTest {

    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun hindiIsDefaultLanguageAndRtlLanguagesAreFlagged() {
        assertEquals("hi", SupportedLanguages.byCode("unknown").code)
        assertTrue(SupportedLanguages.byCode("ur").isRtl)
        assertTrue(SupportedLanguages.byCode("ar").isRtl)
        assertFalse(SupportedLanguages.byCode("hi").isRtl)
    }

    @Test
    fun phoneIntentPlanDeserializesMultiStepPayload() {
        val raw = """
            {
              "isStopCommand": false,
              "spokenReply": "सुबह 7 बजे अलार्म और YouTube खोलने की योजना तैयार है।",
              "summary": "Alarm + YouTube",
              "steps": [
                {
                  "actionType": "SET_ALARM",
                  "title": "Set 7:00 AM alarm",
                  "description": "Open Clock alarm UI",
                  "requiresConfirmation": true,
                  "requiresBiometric": false,
                  "hour": 7,
                  "minute": 0,
                  "label": "Morning"
                },
                {
                  "actionType": "OPEN_APP",
                  "title": "Open YouTube",
                  "description": "Launch YouTube",
                  "requiresConfirmation": false,
                  "requiresBiometric": false,
                  "appName": "YouTube"
                }
              ]
            }
        """.trimIndent()

        val parsed = json.decodeFromString<PhoneIntentPlanDto>(raw)
        assertFalse(parsed.isStopCommand)
        assertEquals(2, parsed.steps.size)
        assertEquals("SET_ALARM", parsed.steps[0].actionType)
        assertEquals(7, parsed.steps[0].hour)
        assertEquals("YouTube", parsed.steps[1].appName)
    }

    @Test
    fun deleteFileConfirmationIsDestructiveAndRequiresBiometricByDefault() {
        val sample = SafFileItem(
            uriString = "content://example/doc/1",
            name = "report.pdf",
            mimeType = "application/pdf",
            sizeBytes = 2048,
            isDirectory = false,
            lastModifiedMs = 0L
        )
        val pending = PendingConfirmation.DeleteFile(sample)
        assertTrue(pending.isDestructive)
        assertTrue(pending.requiresBiometric)
    }
}
