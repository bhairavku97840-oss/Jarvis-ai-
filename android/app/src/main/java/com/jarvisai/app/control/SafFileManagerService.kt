package com.jarvisai.app.control

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import com.jarvisai.app.data.model.ActionResult
import com.jarvisai.app.data.model.SafFileItem
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Scoped File Manager built exclusively on Android Storage Access Framework (SAF).
 * Operates ONLY on folders/files explicitly chosen by the user.
 * Destructive or mutating operations (copy, move, rename, delete) should always be
 * gated by explicit confirmation UI before calling into this service.
 */
class SafFileManagerService(private val context: Context) {

    fun persistTreePermission(treeUri: Uri, flags: Int) {
        val takeFlags = flags and (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        runCatching {
            context.contentResolver.takePersistableUriPermission(
                treeUri,
                if (takeFlags != 0) takeFlags else Intent.FLAG_GRANT_READ_URI_PERMISSION
            )
        }
    }

    fun getFolderDisplayName(folderUri: Uri): String {
        val doc = DocumentFile.fromTreeUri(context, folderUri)
        return doc?.name?.ifBlank { null } ?: folderUri.lastPathSegment ?: "Selected Folder"
    }

    suspend fun listFiles(folderUri: Uri): Result<List<SafFileItem>> = withContext(Dispatchers.IO) {
        runCatching {
            val dir = resolveDirectory(folderUri)
                ?: throw IllegalStateException("Cannot access selected folder. Please choose the folder again.")
            dir.listFiles()
                .map { doc -> doc.toItem() }
                .sortedWith(compareByDescending<SafFileItem> { it.isDirectory }.thenBy { it.name.lowercase() })
        }
    }

    suspend fun searchFiles(
        rootTreeUri: Uri,
        query: String,
        maxDepth: Int = 3,
        maxResults: Int = 80
    ): Result<List<SafFileItem>> = withContext(Dispatchers.IO) {
        runCatching {
            val clean = query.trim().lowercase()
            if (clean.isEmpty()) return@runCatching listFiles(rootTreeUri).getOrThrow()

            val root = resolveDirectory(rootTreeUri)
                ?: throw IllegalStateException("Authorized folder is unavailable.")
            val matches = mutableListOf<SafFileItem>()

            fun walk(dir: DocumentFile, depth: Int) {
                if (depth > maxDepth || matches.size >= maxResults) return
                for (child in dir.listFiles()) {
                    if (matches.size >= maxResults) return
                    val name = child.name.orEmpty()
                    if (name.lowercase().contains(clean)) {
                        matches.add(child.toItem())
                    }
                    if (child.isDirectory && depth < maxDepth) {
                        walk(child, depth + 1)
                    }
                }
            }
            walk(root, 0)
            matches.sortedWith(compareByDescending<SafFileItem> { it.isDirectory }.thenBy { it.name.lowercase() })
        }
    }

    fun openFile(fileUri: Uri, mimeType: String?): ActionResult {
        val resolvedMime = mimeType?.takeIf { it.isNotBlank() && it != "*/*" }
            ?: context.contentResolver.getType(fileUri)
            ?: "*/*"
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(fileUri, resolvedMime)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            context.startActivity(intent)
            ActionResult(true, "Opened file with compatible Android app.")
        } catch (_: ActivityNotFoundException) {
            ActionResult(false, "No app installed to open files of type $resolvedMime.")
        } catch (err: SecurityException) {
            ActionResult(false, "Permission expired for this file: ${err.message ?: "re-select folder"}")
        }
    }

    suspend fun createFolder(parentUri: Uri, rawName: String): ActionResult = withContext(Dispatchers.IO) {
        val name = sanitizeFileName(rawName)
        if (name.isEmpty()) return@withContext ActionResult(false, "Invalid folder name.")
        val dir = resolveDirectory(parentUri)
            ?: return@withContext ActionResult(false, "Target folder is unavailable.")
        val created = dir.createDirectory(name)
        if (created != null) {
            ActionResult(true, "Created folder \"$name\".")
        } else {
            ActionResult(false, "Could not create folder \"$name\". Check write permission.")
        }
    }

    suspend fun renameFile(fileUri: Uri, rawNewName: String): ActionResult = withContext(Dispatchers.IO) {
        val newName = sanitizeFileName(rawNewName)
        if (newName.isEmpty()) return@withContext ActionResult(false, "Invalid file name.")
        val doc = DocumentFile.fromSingleUri(context, fileUri)
            ?: DocumentFile.fromTreeUri(context, fileUri)
            ?: return@withContext ActionResult(false, "File not found.")
        val renamed = runCatching { doc.renameTo(newName) }.getOrDefault(false)
        if (renamed) {
            ActionResult(true, "Renamed to \"$newName\".")
        } else {
            ActionResult(false, "Could not rename file. Provider may disallow renaming.")
        }
    }

    suspend fun copyFile(sourceUri: Uri, targetFolderUri: Uri, overrideName: String? = null): ActionResult =
        withContext(Dispatchers.IO) {
            runCatching {
                val srcDoc = DocumentFile.fromSingleUri(context, sourceUri)
                    ?: throw IllegalStateException("Source file not accessible.")
                if (srcDoc.isDirectory) {
                    throw IllegalArgumentException("Folder copying is not supported directly; select a file.")
                }
                val targetDir = resolveDirectory(targetFolderUri)
                    ?: throw IllegalStateException("Destination folder is not accessible.")
                val mime = srcDoc.type ?: context.contentResolver.getType(sourceUri) ?: "application/octet-stream"
                val baseName = sanitizeFileName(overrideName ?: srcDoc.name ?: "copied_file")
                val destName = if (targetDir.findFile(baseName) != null) "copy_$baseName" else baseName
                val destDoc = targetDir.createFile(mime, destName)
                    ?: throw IllegalStateException("Could not create destination file.")

                context.contentResolver.openInputStream(sourceUri)?.use { input ->
                    context.contentResolver.openOutputStream(destDoc.uri)?.use { output ->
                        input.copyTo(output, bufferSize = 16 * 1024)
                    } ?: throw IllegalStateException("Unable to open destination stream.")
                } ?: throw IllegalStateException("Unable to read source file.")

                ActionResult(true, "Copied to \"${destDoc.name ?: destName}\".")
            }.getOrElse { err ->
                ActionResult(false, err.message ?: "File copy failed.")
            }
        }

    suspend fun moveFile(sourceUri: Uri, targetFolderUri: Uri): ActionResult = withContext(Dispatchers.IO) {
        val copyResult = copyFile(sourceUri, targetFolderUri)
        if (!copyResult.success) return@withContext copyResult

        val srcDoc = DocumentFile.fromSingleUri(context, sourceUri)
        val deleted = runCatching { srcDoc?.delete() ?: false }.getOrDefault(false)
        if (deleted) {
            ActionResult(true, "Moved file successfully.")
        } else {
            ActionResult(
                success = false,
                message = "Copied file to destination, but could not delete the original file automatically."
            )
        }
    }

    suspend fun deleteFile(fileUri: Uri, displayName: String): ActionResult = withContext(Dispatchers.IO) {
        val doc = DocumentFile.fromSingleUri(context, fileUri)
            ?: DocumentFile.fromTreeUri(context, fileUri)
            ?: return@withContext ActionResult(false, "File no longer exists.")
        val ok = runCatching { doc.delete() }.getOrDefault(false)
        if (ok) {
            ActionResult(true, "Deleted \"$displayName\" (user confirmed).")
        } else {
            ActionResult(false, "Could not delete \"$displayName\". Check write permission.")
        }
    }

    private fun resolveDirectory(uri: Uri): DocumentFile? {
        val tree = runCatching { DocumentFile.fromTreeUri(context, uri) }.getOrNull()
        if (tree != null && tree.exists() && tree.isDirectory) return tree
        val single = runCatching { DocumentFile.fromSingleUri(context, uri) }.getOrNull()
        return if (single != null && single.exists() && single.isDirectory) single else null
    }

    private fun sanitizeFileName(raw: String): String =
        raw.replace(Regex("[/\\\\:*?\"<>|\\r\\n]"), "").trim().take(120)

    private fun DocumentFile.toItem(): SafFileItem = SafFileItem(
        uriString = uri.toString(),
        name = name ?: "Unnamed",
        mimeType = type ?: if (isDirectory) "vnd.android.document/directory" else "*/*",
        sizeBytes = if (isDirectory) 0L else length(),
        isDirectory = isDirectory,
        lastModifiedMs = lastModified()
    )
}
