package com.conan.neuro.ui.screens

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.pdf.PdfRenderer
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AttachFile
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Send
import androidx.compose.material.icons.outlined.Stop
import androidx.compose.material.icons.outlined.VolumeOff
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.conan.neuro.core.theme.ElectricBlue
import com.conan.neuro.data.local.MessageEntity
import com.conan.neuro.data.remote.ChatAttachmentDto
import com.conan.neuro.engine.vision.MediaProjectionService
import com.conan.neuro.engine.vision.ScreenShareState
import com.conan.neuro.engine.voice.AndroidSpeechRecognizerEngine
import com.conan.neuro.ui.components.GlassCard
import com.conan.neuro.ui.components.NeuroAiOrb
import com.conan.neuro.ui.components.NeuroFormattedText
import com.conan.neuro.ui.viewmodel.NeuroUiState
import java.io.ByteArrayOutputStream

// 6. AI Chat Screen
@Composable
fun ChatScreen(
    uiState: NeuroUiState,
    messages: List<MessageEntity>,
    onSend: (String, ChatAttachmentDto?) -> Unit,
    onStop: () -> Unit,
    onRegenerate: () -> Unit,
    onNewChat: () -> Unit,
    onOpenDocuments: () -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    var input by remember { mutableStateOf("") }
    var pendingAttachment by remember { mutableStateOf<ChatAttachmentDto?>(null) }

    val imagePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        uri?.let { selected ->
            runCatching {
                val bytes = context.contentResolver.openInputStream(selected)?.use { it.readBytes() }
                if (bytes != null && bytes.size <= 3_800_000) {
                    val mime = context.contentResolver.getType(selected) ?: "image/jpeg"
                    pendingAttachment = ChatAttachmentDto(
                        kind = "image",
                        name = "study-image.jpg",
                        mimeType = mime,
                        data = Base64.encodeToString(bytes, Base64.NO_WRAP)
                    )
                }
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text("NEURO Chat", style = MaterialTheme.typography.titleLarge)
                Text(
                    "${uiState.preferredModelTier} · ${uiState.selectedClass}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Row {
                TextButton(onClick = onOpenDocuments) { Text("PDF") }
                TextButton(onClick = onNewChat) { Text("New") }
            }
        }

        LazyColumn(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (messages.isEmpty() && uiState.streamingReply.isBlank()) {
                item {
                    GlassCard(modifier = Modifier.fillMaxWidth()) {
                        Text(
                            "Connected to the existing CONAN AI backend with streaming replies, Markdown code formatting, and image uploads.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
            items(messages, key = { it.id }) { msg ->
                val isUser = msg.role == "user"
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = if (isUser) Alignment.End else Alignment.Start
                ) {
                    GlassCard(modifier = Modifier.fillMaxWidth(if (isUser) 0.86f else 0.96f)) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                if (isUser) "You" else "CONAN NEURO",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (isUser) ElectricBlue else MaterialTheme.colorScheme.secondary
                            )
                            if (msg.attachmentName != null) {
                                Text(
                                    "Attachment: ${msg.attachmentName}",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            NeuroFormattedText(text = msg.content)
                            if (!isUser) {
                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    IconButton(
                                        onClick = { clipboard.setText(AnnotatedString(msg.content)) },
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(Icons.Outlined.ContentCopy, contentDescription = "Copy", modifier = Modifier.size(16.dp))
                                    }
                                    IconButton(
                                        onClick = onRegenerate,
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(Icons.Outlined.Refresh, contentDescription = "Regenerate", modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }

            if (uiState.isStreaming || uiState.streamingReply.isNotBlank()) {
                item {
                    GlassCard(modifier = Modifier.fillMaxWidth(0.96f)) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("CONAN NEURO · Streaming", style = MaterialTheme.typography.labelSmall, color = ElectricBlue)
                            if (uiState.streamingReply.isBlank()) {
                                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                            } else {
                                NeuroFormattedText(text = uiState.streamingReply)
                            }
                        }
                    }
                }
            }
        }

        if (pendingAttachment != null) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Attached: ${pendingAttachment?.name}", style = MaterialTheme.typography.bodyMedium, color = ElectricBlue)
                TextButton(onClick = { pendingAttachment = null }) { Text("Remove") }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            IconButton(onClick = { imagePicker.launch("image/*") }) {
                Icon(Icons.Outlined.AttachFile, contentDescription = "Attach image")
            }
            OutlinedTextField(
                value = input,
                onValueChange = { input = it },
                placeholder = { Text("Ask CONAN NEURO…") },
                shape = RoundedCornerShape(16.dp),
                maxLines = 4,
                modifier = Modifier.weight(1f)
            )
            if (uiState.isStreaming) {
                IconButton(onClick = onStop) {
                    Icon(Icons.Outlined.Stop, contentDescription = "Stop", tint = MaterialTheme.colorScheme.error)
                }
            } else {
                IconButton(
                    onClick = {
                        if (input.isNotBlank() || pendingAttachment != null) {
                            onSend(input, pendingAttachment)
                            input = ""
                            pendingAttachment = null
                        }
                    }
                ) {
                    Icon(Icons.Outlined.Send, contentDescription = "Send", tint = ElectricBlue)
                }
            }
        }
    }
}

// 7. Voice Assistant Screen
@Composable
fun VoiceScreen(
    uiState: NeuroUiState,
    speechEngine: AndroidSpeechRecognizerEngine,
    isSpeaking: Boolean,
    onTranscriptReady: (String) -> Unit,
    onLanguageChange: (String) -> Unit,
    onToggleContinuous: (Boolean) -> Unit,
    onStopSpeaking: () -> Unit
) {
    val speechState by speechEngine.state.collectAsState()
    val langTag = if (uiState.preferredLanguage == "hindi") "hi-IN" else "en-IN"

    val micPermLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) speechEngine.startListening(langTag)
    }

    LaunchedEffect(speechState.finalText) {
        if (speechState.finalText.isNotBlank() && !speechState.isListening) {
            onTranscriptReady(speechState.finalText)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("NEURO Voice", style = MaterialTheme.typography.headlineMedium)
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                "Engine: ${speechEngine.engineName} (online recognition)",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(modifier = Modifier.height(14.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("hinglish" to "Hinglish", "english" to "EN-IN", "hindi" to "Hindi").forEach { (id, label) ->
                    OutlinedButton(onClick = { onLanguageChange(id) }) {
                        Text(label, color = if (uiState.preferredLanguage == id) ElectricBlue else MaterialTheme.colorScheme.onSurface)
                    }
                }
            }
        }

        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            NeuroAiOrb(
                size = 200.dp,
                isActive = speechState.isListening || isSpeaking,
                amplitude = speechState.rmsDb
            )
            Spacer(modifier = Modifier.height(18.dp))
            Text(
                text = when {
                    speechState.isListening -> speechState.partialText.ifBlank { "Listening…" }
                    !speechState.errorMessage.isNullOrBlank() -> speechState.errorMessage.orEmpty()
                    else -> uiState.voiceStatusNote
                },
                style = MaterialTheme.typography.bodyLarge,
                textAlign = TextAlign.Center,
                color = if (!speechState.errorMessage.isNullOrBlank()) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onBackground
            )
        }

        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Continuous conversation mode", style = MaterialTheme.typography.bodyMedium)
                Switch(checked = uiState.continuousVoiceMode, onCheckedChange = onToggleContinuous)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Button(
                    onClick = {
                        if (speechState.isListening) speechEngine.stopListening()
                        else micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    },
                    modifier = Modifier.height(50.dp),
                    shape = RoundedCornerShape(24.dp)
                ) {
                    Icon(
                        if (speechState.isListening) Icons.Outlined.Stop else Icons.Outlined.Mic,
                        contentDescription = null
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(if (speechState.isListening) "Stop" else "Start Listening")
                }
                if (isSpeaking) {
                    OutlinedButton(onClick = onStopSpeaking, modifier = Modifier.height(50.dp)) {
                        Icon(Icons.Outlined.VolumeOff, contentDescription = null)
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Interrupt")
                    }
                }
            }
        }
    }
}

// 8. Screen Assistant (Vision + MediaProjection)
@Composable
fun VisionScreen(
    uiState: NeuroUiState,
    shareState: ScreenShareState,
    onAnalyzeScreen: (Context, String) -> Unit
) {
    val context = LocalContext.current
    var question by remember { mutableStateOf("Explain what is visible on this screen.") }

    val projectionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            val intent = Intent(context, MediaProjectionService::class.java).apply {
                action = MediaProjectionService.ACTION_START
                putExtra(MediaProjectionService.EXTRA_RESULT_CODE, result.resultCode)
                putExtra(MediaProjectionService.EXTRA_RESULT_DATA, result.data)
            }
            ContextCompat.startForegroundService(context, intent)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("NEURO Vision", style = MaterialTheme.typography.headlineMedium)
        Text(
            "Explicit permission is required before every screen-sharing session. Frames are captured only when you tap Analyse.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    if (shareState.isSharing) "Screen Context Active" else "Screen Context Off",
                    color = if (shareState.isSharing) ElectricBlue else MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.titleMedium
                )
                Text(shareState.statusMessage, style = MaterialTheme.typography.bodyMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (!shareState.isSharing) {
                        Button(onClick = {
                            val mgr = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                            projectionLauncher.launch(mgr.createScreenCaptureIntent())
                        }) { Text("Grant Screen Access") }
                    } else {
                        Button(onClick = { onAnalyzeScreen(context, question) }, enabled = !uiState.visionLoading) {
                            Text(if (uiState.visionLoading) "Analysing…" else "Analyse Screen")
                        }
                        OutlinedButton(onClick = {
                            context.startService(Intent(context, MediaProjectionService::class.java).apply {
                                action = MediaProjectionService.ACTION_STOP
                            })
                        }) { Text("Stop Sharing") }
                    }
                }
            }
        }

        OutlinedTextField(
            value = question,
            onValueChange = { question = it },
            label = { Text("What should CONAN NEURO explain?") },
            modifier = Modifier.fillMaxWidth()
        )

        shareState.lastCapturedBitmap?.let { bmp ->
            GlassCard(modifier = Modifier.fillMaxWidth()) {
                Image(
                    bitmap = bmp.asImageBitmap(),
                    contentDescription = "Captured screen preview",
                    modifier = Modifier.fillMaxWidth().height(200.dp).clip(RoundedCornerShape(12.dp)),
                    contentScale = ContentScale.Crop
                )
            }
        }

        if (uiState.visionLoading) {
            CircularProgressIndicator(modifier = Modifier.align(Alignment.CenterHorizontally))
        }

        uiState.visionResponse?.let { res ->
            if (res.ok) {
                GlassCard(modifier = Modifier.fillMaxWidth()) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (res.title.isNotBlank()) Text(res.title, style = MaterialTheme.typography.titleMedium)
                        val body = res.explanation.ifBlank { res.summary.ifBlank { res.spokenScript } }
                        NeuroFormattedText(text = body)
                    }
                }
            }
        }
    }
}

// 9. Document Viewer (Native Android PdfRenderer)
@Composable
fun DocumentViewerScreen(
    uiState: NeuroUiState,
    onAnalyzePage: (question: String, imageBase64: String, fileName: String, page: Int, total: Int) -> Unit
) {
    val context = LocalContext.current
    var pdfUri by remember { mutableStateOf<Uri?>(null) }
    var pageIndex by remember { mutableIntStateOf(0) }
    var pageCount by remember { mutableIntStateOf(0) }
    var pageBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var question by remember { mutableStateOf("Summarise and explain this PDF page clearly.") }

    val picker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            pdfUri = uri
            pageIndex = 0
        }
    }

    DisposableEffect(pdfUri, pageIndex) {
        var renderer: PdfRenderer? = null
        val pfd = pdfUri?.let { runCatching { context.contentResolver.openFileDescriptor(it, "r") }.getOrNull() }
        if (pfd != null) {
            runCatching {
                renderer = PdfRenderer(pfd)
                pageCount = renderer!!.pageCount
                val page = renderer!!.openPage(pageIndex.coerceIn(0, (pageCount - 1).coerceAtLeast(0)))
                val bmp = Bitmap.createBitmap(page.width, page.height, Bitmap.Config.ARGB_8888)
                page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                page.close()
                pageBitmap = bmp
            }
        }
        onDispose {
            runCatching { renderer?.close() }
            runCatching { pfd?.close() }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Document Viewer", style = MaterialTheme.typography.headlineMedium)
            Button(onClick = { picker.launch(arrayOf("application/pdf")) }) {
                Text("Open PDF")
            }
        }

        val currentBmp = pageBitmap
        if (currentBmp == null) {
            GlassCard(modifier = Modifier.fillMaxWidth()) {
                Text(
                    "Open any NCERT chapter or study PDF. Pages render natively on-device via Android PdfRenderer.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        } else {
            Image(
                bitmap = currentBmp.asImageBitmap(),
                contentDescription = "PDF Page ${pageIndex + 1}",
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp))
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedButton(onClick = { if (pageIndex > 0) pageIndex-- }, enabled = pageIndex > 0) { Text("Previous") }
                Text("Page ${pageIndex + 1} / $pageCount")
                OutlinedButton(onClick = { if (pageIndex < pageCount - 1) pageIndex++ }, enabled = pageIndex < pageCount - 1) { Text("Next") }
            }
            OutlinedTextField(
                value = question,
                onValueChange = { question = it },
                label = { Text("Ask about this page") },
                modifier = Modifier.fillMaxWidth()
            )
            Button(
                onClick = {
                    val baos = ByteArrayOutputStream()
                    currentBmp.compress(Bitmap.CompressFormat.JPEG, 78, baos)
                    val encoded = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
                    onAnalyzePage(question, encoded, "document.pdf", pageIndex + 1, pageCount)
                },
                enabled = !uiState.visionLoading,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (uiState.visionLoading) "Analysing page…" else "Explain This Page")
            }
        }

        uiState.visionResponse?.let { res ->
            if (res.ok) {
                GlassCard(modifier = Modifier.fillMaxWidth()) {
                    NeuroFormattedText(text = res.explanation.ifBlank { res.summary.ifBlank { res.spokenScript } })
                }
            }
        }
    }
}
