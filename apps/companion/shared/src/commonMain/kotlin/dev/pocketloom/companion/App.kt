package dev.pocketloom.companion

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import kotlinx.coroutines.delay

public const val TAG_CODE: String = "code-field"
public const val TAG_SCAN: String = "scan-button"
public const val TAG_PAIRING_ERROR: String = "pairing-error"

/** How long the "Rendering native widgets" step stays active after the first snapshot arrives. */
private const val RENDER_STEP_MILLIS = 450L

@Composable
public fun App(
    initialServerUrl: String? = null,
    initialCode: String? = null,
    openPreviewWhenReady: Boolean = false,
) {
    val state =
        remember {
            CompanionState(
                initialServer = initialServerUrl?.takeIf { it.isNotBlank() } ?: defaultServerUrl(),
                initialCode = initialCode,
                // Sample implementations, see SampleData.kt. Swap in real ones when the backends exist.
                projects = SampleProjectsRepository(),
                review = SampleReviewRepository(),
                export = SampleExportRepository(),
            )
        }

    // Links from outside (deep link, system camera) and from the in-app scanner share one path.
    val inbox = PairingInbox.link
    LaunchedEffect(inbox) {
        if (inbox != null) {
            state.pair(inbox)
            PairingInbox.link = null
        }
    }

    // One socket per (server, code); a reload bumps the tick and reconnects.
    val target = state.session
    val key =
        when (target) {
            is Session.Connecting -> target.server to target.code
            is Session.Live -> target.server to target.code
            else -> null
        }
    LaunchedEffect(key, state.reloadTick) {
        if (key != null) state.client.connect(key.first, key.second).collect { state.onEvent(it) }
    }
    val rendering = (target as? Session.Live)?.ready == false
    LaunchedEffect(rendering) {
        if (rendering) {
            delay(RENDER_STEP_MILLIS)
            state.markReady()
        }
    }

    // Scripted runs (`-openPreview 1`) skip the "Open preview" tap once the project has rendered.
    val ready = (target as? Session.Live)?.ready == true
    LaunchedEffect(ready) {
        if (openPreviewWhenReady && ready) state.router.go(Route.Preview)
    }

    PlTheme(state.settings.appearance) { Shell(state) }
}
