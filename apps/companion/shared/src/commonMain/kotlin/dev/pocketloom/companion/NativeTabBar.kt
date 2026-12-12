package dev.pocketloom.companion

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

/**
 * A platform-drawn bottom tab bar, overlaid at the bottom of its parent (iOS, with Liquid Glass).
 * Only call it when [nativeTabBarAvailable]; otherwise draw the Material bar.
 */
@Composable
internal expect fun NativeTabBar(
    titles: List<String>,
    icons: List<String>,
    selected: Int,
    tintHex: String,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
)

/** True when the host app supplied a native tab bar. */
internal expect fun nativeTabBarAvailable(): Boolean

/** Height the overlaid native bar occupies, so scrolling content can leave room for it. */
internal const val NATIVE_TAB_BAR_HEIGHT_DP = 84
