package dev.pocketloom.companion

import androidx.compose.ui.window.ComposeUIViewController
import platform.Foundation.NSUserDefaults
import platform.UIKit.UIViewController

/** Launch arguments `-serverUrl <url> -code <CODE>` are surfaced by NSUserDefaults. */
public fun MainViewController(): UIViewController {
    val defaults = NSUserDefaults.standardUserDefaults
    return ComposeUIViewController { App(defaults.stringForKey("serverUrl"), defaults.stringForKey("code")) }
}
