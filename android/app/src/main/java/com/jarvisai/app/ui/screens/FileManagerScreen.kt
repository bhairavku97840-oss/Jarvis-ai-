package com.jarvisai.app.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.AudioFile
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.CreateNewFolder
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.DriveFileMove
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.jarvisai.app.data.model.SafFileItem
import com.jarvisai.app.ui.theme.JarvisCyan
import com.jarvisai.app.ui.theme.JarvisError
import com.jarvisai.app.ui.theme.JarvisWarning
import com.jarvisai.app.viewmodel.JarvisUiState

/**
 * Storage Access Framework (SAF) File Manager screen.
 * Operates strictly inside user-chosen folders/documents — never accesses unauthorized storage.
 */
@Composable
fun FileManagerScreen(
    uiState: JarvisUiState,
    onBack: () -> Unit,
    onFolderPicked: (Uri, Int) -> Unit,
    onSingleFilePicked: (Uri) -> Unit,
    onReload: () -> Unit,
    onSearch: (String) -> Unit,
    onOpenItem: (SafFileItem) -> Unit,
    onCreateFolder: (String) -> Unit,
    onRequestRename: (SafFileItem, String) -> Unit,
    onBeginCopyOrMove: (SafFileItem, Boolean) -> Unit,
    onCancelCopyOrMove: () -> Unit,
    onRequestDelete: (SafFileItem) -> Unit
) {
    val isHi = uiState.isHindi
    var showNewFolderDialog by remember { mutableStateOf(false) }
    var newFolderName by remember { mutableStateOf("") }
    var renameTarget by remember { mutableStateOf<SafFileItem?>(null) }
    var renameText by remember { mutableStateOf("") }

    val folderPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocumentTree()
    ) { uri ->
        if (uri != null) {
            onFolderPicked(
                uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            )
        } else {
            onCancelCopyOrMove()
        }
    }

    val singleDocPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) onSingleFilePicked(uri)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack) {
                    Icon(Icons.Default.ArrowBack, contentDescription = "Back")
                }
                Column {
                    Text(
                        text = if (isHi) "फ़ाइल मैनेजर (SAF)" else "File Manager (SAF)",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        text = uiState.safFolderName.ifBlank {
                            if (isHi) "कोई फ़ोल्डर चयनित नहीं" else "No folder authorized yet"
                        },
                        style = MaterialTheme.typography.labelMedium,
                        color = JarvisCyan,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            Row {
                if (uiState.safFolderUri != null) {
                    IconButton(onClick = { showNewFolderDialog = true }) {
                        Icon(Icons.Default.CreateNewFolder, contentDescription = "New Folder")
                    }
                    IconButton(onClick = onReload) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh")
                    }
                }
            }
        }

        // Action row: authorize folder or open a single file
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Button(
                onClick = { folderPicker.launch(null) },
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(12.dp)
            ) {
                Icon(Icons.Default.FolderOpen, null, Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (isHi) "फ़ोल्डर चुनें" else "Choose Folder")
            }
            OutlinedButton(
                onClick = {
                    singleDocPicker.launch(
                        arrayOf("application/pdf", "image/*", "audio/*", "text/*", "*/*")
                    )
                },
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(12.dp)
            ) {
                Icon(Icons.Default.Description, null, Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (isHi) "फ़ाइल खोलें" else "Open File")
            }
        }

        Spacer(Modifier.height(10.dp))

        if (uiState.safFolderUri != null) {
            OutlinedTextField(
                value = uiState.safSearchQuery,
                onValueChange = onSearch,
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                leadingIcon = { Icon(Icons.Default.Search, null) },
                placeholder = { Text(if (isHi) "अधिकृत फ़ोल्डर में खोजें..." else "Search authorized files...") },
                shape = RoundedCornerShape(12.dp)
            )
            Spacer(Modifier.height(10.dp))
        }

        uiState.filesError?.let { err ->
            Text(
                text = err,
                color = JarvisError,
                style = MaterialTheme.typography.bodyMedium,
                modifier = Modifier.padding(vertical = 6.dp)
            )
        }

        when {
            uiState.safFolderUri == null -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                    ) {
                        Column(
                            modifier = Modifier.padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(Icons.Default.FolderOpen, null, tint = JarvisCyan, modifier = Modifier.size(40.dp))
                            Text(
                                text = if (isHi) "Android Storage Access Framework" else "Scoped Folder Access Only",
                                style = MaterialTheme.typography.titleMedium
                            )
                            Text(
                                text = if (isHi) {
                                    "JARVIS केवल उसी फ़ोल्डर तक पहुंचता है जिसे आप चुनते हैं। कॉपी, मूव, रीनेम और डिलीट से पहले पुष्टि ली जाती है।"
                                } else {
                                    "JARVIS accesses only folders you explicitly select. Copy, move, rename, and delete always require your confirmation."
                                },
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }
            uiState.isLoadingFiles -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = JarvisCyan)
                }
            }
            uiState.safFiles.isEmpty() -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text(
                        text = if (isHi) "कोई फ़ाइल नहीं मिली।" else "No files found in this folder.",
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            else -> {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxSize()
                ) {
                    items(uiState.safFiles, key = { it.uriString }) { item ->
                        Surface(
                            onClick = { onOpenItem(item) },
                            shape = RoundedCornerShape(12.dp),
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Icon(
                                        imageVector = when {
                                            item.isDirectory -> Icons.Default.Folder
                                            item.mimeType.contains("pdf", true) -> Icons.Default.PictureAsPdf
                                            item.mimeType.startsWith("image/", true) -> Icons.Default.Image
                                            item.mimeType.startsWith("audio/", true) -> Icons.Default.AudioFile
                                            else -> Icons.Default.Description
                                        },
                                        contentDescription = null,
                                        tint = if (item.isDirectory) JarvisWarning else JarvisCyan
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = item.name,
                                            fontWeight = FontWeight.Medium,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Text(
                                            text = if (item.isDirectory) "Folder" else formatSize(item.sizeBytes),
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.End
                                ) {
                                    IconButton(onClick = {
                                        renameTarget = item
                                        renameText = item.name
                                    }) {
                                        Icon(Icons.Default.Edit, contentDescription = "Rename", modifier = Modifier.size(18.dp))
                                    }
                                    if (!item.isDirectory) {
                                        IconButton(onClick = {
                                            onBeginCopyOrMove(item, false)
                                            folderPicker.launch(null)
                                        }) {
                                            Icon(Icons.Default.ContentCopy, contentDescription = "Copy", modifier = Modifier.size(18.dp))
                                        }
                                        IconButton(onClick = {
                                            onBeginCopyOrMove(item, true)
                                            folderPicker.launch(null)
                                        }) {
                                            Icon(Icons.Default.DriveFileMove, contentDescription = "Move", modifier = Modifier.size(18.dp))
                                        }
                                    }
                                    IconButton(onClick = { onRequestDelete(item) }) {
                                        Icon(
                                            Icons.Default.Delete,
                                            contentDescription = "Delete",
                                            tint = JarvisError,
                                            modifier = Modifier.size(18.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                    item { Spacer(Modifier.height(16.dp)) }
                }
            }
        }
    }

    if (showNewFolderDialog) {
        AlertDialog(
            onDismissRequest = { showNewFolderDialog = false },
            title = { Text(if (isHi) "नया फ़ोल्डर बनाएं" else "Create Folder") },
            text = {
                OutlinedTextField(
                    value = newFolderName,
                    onValueChange = { newFolderName = it },
                    singleLine = true,
                    placeholder = { Text(if (isHi) "फ़ोल्डर का नाम" else "Folder name") }
                )
            },
            confirmButton = {
                Button(onClick = {
                    val name = newFolderName.trim()
                    if (name.isNotEmpty()) onCreateFolder(name)
                    newFolderName = ""
                    showNewFolderDialog = false
                }) {
                    Text(if (isHi) "बनाएं" else "Create")
                }
            },
            dismissButton = {
                TextButton(onClick = { showNewFolderDialog = false }) {
                    Text(if (isHi) "रद्द करें" else "Cancel")
                }
            }
        )
    }

    renameTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { renameTarget = null },
            title = { Text(if (isHi) "नाम बदलें" else "Rename Item") },
            text = {
                OutlinedTextField(
                    value = renameText,
                    onValueChange = { renameText = it },
                    singleLine = true
                )
            },
            confirmButton = {
                Button(onClick = {
                    val trimmed = renameText.trim()
                    if (trimmed.isNotEmpty() && trimmed != target.name) {
                        onRequestRename(target, trimmed)
                    }
                    renameTarget = null
                }) {
                    Text(if (isHi) "आगे बढ़ें" else "Continue")
                }
            },
            dismissButton = {
                TextButton(onClick = { renameTarget = null }) {
                    Text(if (isHi) "रद्द करें" else "Cancel")
                }
            }
        )
    }
}

private fun formatSize(bytes: Long): String = when {
    bytes < 1024L -> "$bytes B"
    bytes < 1024L * 1024L -> "${bytes / 1024L} KB"
    else -> String.format("%.1f MB", bytes / (1024.0 * 1024.0))
}
