package dev.pocketloom.companion

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.UIKitInteropProperties
import androidx.compose.ui.viewinterop.UIKitViewController
import platform.UIKit.UIViewController

/** One native tab bar instance. The Swift host implements it with a SwiftUI view (Liquid Glass on iOS 26+). */
public interface GlassTabBarView {
    public val controller: UIViewController

    /** Called whenever the tabs or the selection change. [icons] are the project's icon names (home, chart, person …); [tintHex] is its primary colour like #4F46E5, or empty. */
    public fun update(
        titles: List<String>,
        icons: List<String>,
        selected: Int,
        tintHex: String,
        onSelect: (Int) -> Unit,
    )
}

/** Creates [GlassTabBarView]s. Registered once by the Swift host through `MainViewController(glassTabBars:)`. */
public interface GlassTabBarHost {
    public fun create(): GlassTabBarView
}

internal object GlassTabBars {
    var host: GlassTabBarHost? = null
}

@Composable
internal actual fun NativeTabBar(
    titles: List<String>,
    icons: List<String>,
    selected: Int,
    tintHex: String,
    onSelect: (Int) -> Unit,
    modifier: Modifier,
) {
    val host = GlassTabBars.host ?: return
    val view = remember { host.create() }
    UIKitViewController(
        factory = { view.controller },
        modifier = modifier.fillMaxWidth().height(NATIVE_TAB_BAR_HEIGHT_DP.dp),
        update = { view.update(titles, icons, selected, tintHex, onSelect) },
        properties = UIKitInteropProperties(isInteractive = true, isNativeAccessibilityEnabled = true),
    )
}

internal actual fun nativeTabBarAvailable(): Boolean = GlassTabBars.host != null
