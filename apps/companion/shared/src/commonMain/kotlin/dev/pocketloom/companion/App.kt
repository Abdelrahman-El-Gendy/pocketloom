package dev.pocketloom.companion

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp

private fun hex(
    s: String?,
    fallback: Color,
): Color {
    val h = s?.removePrefix("#") ?: return fallback
    return if (h.length == 6) h.toLongOrNull(16)?.let { Color(0xFF000000 or it) } ?: fallback else fallback
}

private sealed interface Session {
    data object Idle : Session

    data class Connecting(
        val server: String,
        val code: String,
    ) : Session

    data class Live(
        val server: String,
        val code: String,
        val doc: PpmDoc,
        val rev: Int,
    ) : Session

    data class Failed(
        val reason: String,
    ) : Session
}

public const val TAG_CODE: String = "code-field"
public const val TAG_SCAN: String = "scan-button"
public const val TAG_PAIRING_ERROR: String = "pairing-error"

@Composable
public fun App(
    initialServerUrl: String? = null,
    initialCode: String? = null,
) {
    var server by remember { mutableStateOf(initialServerUrl?.takeIf { it.isNotBlank() } ?: defaultServerUrl()) }
    var code by remember { mutableStateOf(initialCode.orEmpty().uppercase().take(6)) }
    var session by remember {
        mutableStateOf<Session>(if (code.length == 6) Session.Connecting(server, code) else Session.Idle)
    }
    val client = remember { PreviewClient() }
    var scanning by remember { mutableStateOf(false) }
    var pairingError by remember { mutableStateOf<String?>(null) }

    // Links from outside (deep link, system camera) and from the in-app scanner share one path.
    fun pair(text: String): Boolean {
        val link = parsePairingLink(text)
        if (link == null) {
            pairingError = "That code is not from Pocketloom."
            return false
        }
        pairingError = null
        server = link.server
        code = link.code
        scanning = false
        session = Session.Connecting(link.server, link.code)
        return true
    }
    val inbox = PairingInbox.link
    LaunchedEffect(inbox) {
        if (inbox != null) {
            pair(inbox)
            PairingInbox.link = null
        }
    }

    val target = session
    if (target is Session.Connecting || target is Session.Live) {
        val (s, c) =
            if (target is Session.Connecting) {
                target.server to target.code
            } else {
                (target as Session.Live).let {
                    it.server to it.code
                }
            }
        LaunchedEffect(s, c) {
            client.connect(s, c).collect { ev ->
                session =
                    when (ev) {
                        is ConnectionEvent.Message -> Session.Live(s, c, ev.message.doc, ev.message.rev)
                        is ConnectionEvent.Closed -> Session.Failed(ev.reason)
                    }
            }
        }
    }

    val colors =
        lightColorScheme(
            primary = hex((session as? Session.Live)?.doc?.tokens?.get("primary"), Color(0xFF4F46E5)),
        )
    MaterialTheme(colorScheme = colors) {
        Surface(Modifier.fillMaxSize()) {
            if (scanning) {
                Box(Modifier.fillMaxSize()) {
                    QrScanner(onScanned = { pair(it) }, onClose = { scanning = false })
                    pairingError?.let {
                        Text(
                            it,
                            color = MaterialTheme.colorScheme.error,
                            modifier =
                                Modifier
                                    .align(Alignment.BottomCenter)
                                    .safeDrawingPadding()
                                    .padding(24.dp)
                                    .testTag(TAG_PAIRING_ERROR),
                        )
                    }
                }
                return@Surface
            }
            Column(
                Modifier.safeDrawingPadding().padding(16.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                when (val s = session) {
                    is Session.Live -> {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("${s.doc.name} · rev ${s.rev}", style = MaterialTheme.typography.labelMedium)
                            TextButton(onClick = { session = Session.Idle }) { Text("Disconnect") }
                        }
                        val nav = remember(s.doc.startScreenId) { Navigator(s.doc.startScreenId) }
                        val screen = s.doc.screen(nav.current) ?: s.doc.screen(s.doc.startScreenId)
                        if (screen != null) PpmNodeView(screen.root, nav) else Text("This project has no screens yet.")
                    }
                    else -> {
                        Text("Pocketloom", style = MaterialTheme.typography.headlineMedium)
                        Text("Scan the QR code in the editor's Preview dialog, or enter the 6-character code.")
                        Button(onClick = {
                            pairingError = null
                            scanning = true
                        }, modifier = Modifier.testTag(TAG_SCAN)) { Text("Scan QR code") }
                        OutlinedTextField(
                            server,
                            { server = it },
                            label = { Text("Server") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(code, {
                            code = it.uppercase().take(6)
                        }, label = { Text("Session code") }, singleLine = true, modifier = Modifier.fillMaxWidth().testTag(TAG_CODE))
                        Button(enabled = code.length == 6 && s !is Session.Connecting, onClick = {
                            session =
                                Session.Connecting(server, code)
                        }) {
                            Text(if (s is Session.Connecting) "Connecting…" else "Connect")
                        }
                        if (s is Session.Failed) Text(s.reason, color = MaterialTheme.colorScheme.error)
                        pairingError?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                    }
                }
            }
        }
    }
}
