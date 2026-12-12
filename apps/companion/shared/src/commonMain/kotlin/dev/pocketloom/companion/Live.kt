package dev.pocketloom.companion

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp

internal const val TAG_TABBAR = "tab-bar"
internal const val TAG_PERMISSION = "permission-dialog"
internal const val TAG_LIVE_BAR = "live-bar"

private fun hex(
    s: String?,
    fallback: Color,
): Color {
    val h = s?.removePrefix("#") ?: return fallback
    return if (h.length == 6) h.toLongOrNull(16)?.let { Color(0xFF000000 or it) } ?: fallback else fallback
}

/** The Live bar: the only Pocketloom chrome on the preview screen. Tapping it opens the developer menu. */
@Composable
private fun LiveBar(
    live: Session.Live,
    state: CompanionState,
) {
    val c = Pl.c
    val t = Pl.t
    Column(Modifier.fillMaxWidth().testTag(TAG_LIVE_BAR)) {
        Row(
            Modifier
                .fillMaxWidth()
                .height(34.dp)
                .background(c.sf)
                .plClick { state.router.openDevMenu() }
                .padding(horizontal = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (live.runtime.canGoBack) {
                Row(Modifier.plClick { live.runtime.back() }, verticalAlignment = Alignment.CenterVertically) {
                    PlIconView(PlIcon.ChevronLeft, c.act, size = 18.dp, strokeWidth = 1.6f)
                }
            }
            PulseDot()
            // No latency number: the relay messages carry no timestamp to measure against.
            PlText("Live · ${live.doc.name} · rev ${live.rev}", t.body(12f), Modifier.weight(1f), maxLines = 1, tabular = true)
            PlText("Tap for menu", t.body(12f), color = c.act)
            PlIconView(PlIcon.Smartphone, c.act, size = 15.dp, strokeWidth = 1.6f)
        }
        HairLine()
    }
}

/** A connected preview: the Live bar, the user's current screen (Layer B), and the project's own tab bar when it has one. */
@Composable
internal fun LivePreview(
    live: Session.Live,
    state: CompanionState,
) {
    val rt = live.runtime
    val doc = live.doc
    val screen = doc.screen(rt.current.screenId)
    val showTabs = doc.tabs.size >= 2 && doc.tabs.any { it.screenId == rt.current.screenId }
    val primary = hex(doc.tokens["primary"], Color(0xFF4F46E5))
    // Layer B: the project's own theme. It follows the chrome's light or dark mode but never the chrome palette.
    val scheme = if (Pl.c.dark) darkColorScheme(primary = primary) else lightColorScheme(primary = primary)
    Column(Modifier.fillMaxSize()) {
        LiveBar(live, state)
        MaterialTheme(colorScheme = scheme) {
            val native = showTabs && nativeTabBarAvailable()
            Box(Modifier.weight(1f).fillMaxWidth()) {
                CompositionLocalProvider(LocalShowBounds provides state.showBounds) {
                    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
                            if (screen != null) PpmNodeView(screen.root, rt) else Text("This project has no screens yet.")
                            // The native bar floats over the content, so the end of the scroll leaves room for it.
                            if (native) Spacer(Modifier.height(NATIVE_TAB_BAR_HEIGHT_DP.dp))
                        }
                    }
                }
                if (native) {
                    NativeTabBar(
                        titles = doc.tabs.map { it.label },
                        icons = doc.tabs.map { it.icon },
                        selected = doc.tabs.indexOfFirst { it.screenId == rt.current.screenId },
                        tintHex = doc.tokens["primary"].orEmpty(),
                        onSelect = { rt.selectTab(doc.tabs[it].screenId) },
                        modifier = Modifier.align(Alignment.BottomCenter).testTag(TAG_TABBAR),
                    )
                }
            }
            if (showTabs && !native) {
                NavigationBar(Modifier.testTag(TAG_TABBAR), windowInsets = WindowInsets(0, 0, 0, 0)) {
                    doc.tabs.forEach { tab ->
                        NavigationBarItem(
                            selected = tab.screenId == rt.current.screenId,
                            onClick = { rt.selectTab(tab.screenId) },
                            icon = { Text("•") },
                            label = { Text(tab.label) },
                        )
                    }
                }
            }
        }
    }
}
