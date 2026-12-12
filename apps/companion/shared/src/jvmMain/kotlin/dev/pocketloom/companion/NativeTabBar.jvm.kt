package dev.pocketloom.companion

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

@Composable
internal actual fun NativeTabBar(
    titles: List<String>,
    icons: List<String>,
    selected: Int,
    tintHex: String,
    onSelect: (Int) -> Unit,
    modifier: Modifier,
) = Unit

internal actual fun nativeTabBarAvailable(): Boolean = false
