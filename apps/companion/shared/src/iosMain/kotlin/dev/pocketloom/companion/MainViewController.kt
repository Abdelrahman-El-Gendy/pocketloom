package dev.pocketloom.companion

import androidx.compose.ui.window.ComposeUIViewController
import platform.Foundation.NSUserDefaults
import platform.UIKit.UIViewController

/**
 * Launch arguments are surfaced by NSUserDefaults: `-serverUrl <url> -code <CODE>` (add `-openPreview 1` to land on the preview), or `-pairingLink <pocketloom://pair?...>`
 * which takes the same path as a link opened from outside the app (handy for scripted runs).
 */
@Suppress("ktlint:standard:function-naming") // name is the contract with the Swift host
public fun MainViewController(glassTabBars: GlassTabBarHost? = null): UIViewController {
    GlassTabBars.host = glassTabBars
    val defaults = NSUserDefaults.standardUserDefaults
    defaults.stringForKey("pairingLink")?.let { PairingInbox.link = it }
    return ComposeUIViewController {
        App(defaults.stringForKey("serverUrl"), defaults.stringForKey("code"), defaults.boolForKey("openPreview"))
    }
}
