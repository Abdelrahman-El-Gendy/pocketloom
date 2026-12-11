package dev.pocketloom.companion

import platform.Foundation.NSDate
import platform.Foundation.NSTimeZone
import platform.Foundation.localTimeZone

internal actual fun defaultServerUrl(): String = "http://localhost:8081"

internal actual val isIos: Boolean = true

internal actual fun localOffsetSeconds(epochMillis: Long): Int = NSTimeZone.localTimeZone.secondsFromGMTForDate(NSDate()).toInt()

@androidx.compose.runtime.Composable
internal actual fun SystemBackHandler(
    enabled: Boolean,
    onBack: () -> Unit,
) = Unit
