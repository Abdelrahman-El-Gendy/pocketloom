package dev.pocketloom.companion

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlin.time.Clock
import kotlin.time.ExperimentalTime

internal sealed interface Session {
    data object Idle : Session

    data class Connecting(
        val server: String,
        val code: String,
        /** True once the socket is open (the session was found); the snapshot is still on its way. */
        val opened: Boolean = false,
    ) : Session

    data class Live(
        val server: String,
        val code: String,
        val runtime: AppRuntime,
        val doc: PpmDoc,
        val rev: Int,
        /** False for the moment between the first snapshot and the first rendered frame (step 3 of Connecting). */
        val ready: Boolean = false,
    ) : Session

    data class Failed(
        val reason: String,
    ) : Session
}

internal data class RecentSession(
    val server: String,
    val code: String,
    val project: String,
    val editor: String,
    val atMillis: Long,
)

internal fun hostOf(server: String): String =
    server
        .substringAfter("://")
        .substringBefore('/')
        .ifBlank { server }

internal fun ageLabel(deltaMillis: Long): String {
    val min = deltaMillis / 60_000
    return when {
        min < 1 -> "just now"
        min < 60 -> "$min min ago"
        min < 24 * 60 -> "${min / 60} h ago"
        else -> "${min / (24 * 60)} d ago"
    }
}

@OptIn(ExperimentalTime::class)
private fun nowMillis(): Long = Clock.System.now().toEpochMilliseconds()

/**
 * Everything the screens share: navigation, the pairing session, settings and the console.
 * It owns no UI; `App` drives the network collection and calls [onEvent].
 */
internal class CompanionState(
    initialServer: String,
    initialCode: String?,
    val projects: ProjectsRepository,
    val review: ReviewRepository,
    val export: ExportRepository,
    val log: ConsoleLog = ConsoleLog(),
    private val now: () -> Long = ::nowMillis,
) {
    val router = Router()
    val settings = SettingsState()
    val client by lazy { PreviewClient() }

    var server by mutableStateOf(initialServer)
    var code by mutableStateOf(initialCode.orEmpty().uppercase().take(6))
    var session by mutableStateOf<Session>(Session.Idle)
        private set
    var pairingError by mutableStateOf<String?>(null)
    var cameraOn by mutableStateOf(false)
    var showBounds by mutableStateOf(false)
    var reloadTick by mutableStateOf(0)
        private set
    var toast by mutableStateOf<String?>(null)
    val recents = mutableStateListOf<RecentSession>()
    var workspace by mutableStateOf(projects.workspaces.first())
    var selectedProject by mutableStateOf<ProjectSummary?>(null)

    init {
        if (code.length == 6) connect(server, code)
    }

    val live: Session.Live? get() = session as? Session.Live

    fun showToast(message: String) {
        toast = message
    }

    /** One path for links from outside (deep link, system camera) and from the in-app scanner. */
    fun pair(text: String): Boolean {
        val link = parsePairingLink(text)
        if (link == null) {
            pairingError = "That code is not from Pocketloom."
            return false
        }
        server = link.server
        code = link.code
        connect(link.server, link.code)
        return true
    }

    fun connect(
        server: String,
        code: String,
    ) {
        pairingError = null
        cameraOn = false
        this.server = server
        this.code = code
        session = Session.Connecting(server, code)
        router.go(Route.Connecting)
    }

    /** Folds one connection event into the session. Called for every event of the live socket. */
    fun onEvent(event: ConnectionEvent) {
        val current = session
        when (event) {
            ConnectionEvent.Opened -> if (current is Session.Connecting) session = current.copy(opened = true)
            is ConnectionEvent.Message -> {
                val doc = event.message.doc
                if (current is Session.Connecting) {
                    val rt = AppRuntime(doc, log)
                    session = Session.Live(current.server, current.code, rt, doc, event.message.rev)
                    log.info("PreviewRuntime", "Connected to ${hostOf(current.server)}")
                    log.info("PPM", "Loaded ${doc.screens.size} screens · ${doc.screens.sumOf { countNodes(it.root) }} nodes")
                    recents.removeAll { it.server == current.server && it.code == current.code }
                    recents.add(0, RecentSession(current.server, current.code, doc.name, hostOf(current.server), now()))
                } else if (current is Session.Live) {
                    current.runtime.update(doc)
                    session = current.copy(doc = doc, rev = event.message.rev)
                    val what = if (event.message is PreviewMessage.Patch) "Applied patch" else "Received snapshot"
                    log.info("Patch", "$what · rev ${event.message.rev}")
                }
            }
            is ConnectionEvent.Closed -> {
                log.error("PreviewRuntime", event.reason)
                if (current is Session.Connecting || current is Session.Live) {
                    session = Session.Failed(event.reason)
                    pairingError = event.reason
                    if (router.route in setOf(Route.Connecting, Route.Preview, Route.Console, Route.Permissions)) router.go(Route.Scan)
                }
            }
        }
    }

    /** The first frame is on screen: the last connecting step is done. */
    fun markReady() {
        val s = session
        if (s is Session.Live && !s.ready) session = s.copy(ready = true)
    }

    fun disconnect() {
        if (session is Session.Live || session is Session.Connecting) log.info("PreviewRuntime", "Disconnected")
        session = Session.Idle
        showBounds = false
        router.go(Route.Scan)
    }

    /** Dev menu > Reload: rebuild the runtime and ask the relay for a fresh snapshot by reconnecting. */
    fun reload() {
        val s = live ?: return
        s.runtime.reset()
        log.info("PreviewRuntime", "Full reload")
        reloadTick++
        router.go(Route.Preview)
    }

    fun signIn() {
        // TODO(auth): the companion has no real sign-in yet. Magic link, Google and GitHub all just continue.
        router.go(Route.Projects)
    }

    fun signOut() {
        disconnect()
        router.go(Route.SignIn)
    }

    fun ageOf(r: RecentSession): String = ageLabel(now() - r.atMillis)
}
