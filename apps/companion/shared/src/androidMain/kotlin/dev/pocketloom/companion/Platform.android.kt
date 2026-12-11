package dev.pocketloom.companion

internal actual fun defaultServerUrl(): String = "http://10.0.2.2:8081"

internal actual val isIos: Boolean = false

internal actual fun localOffsetSeconds(epochMillis: Long): Int =
    java.util.TimeZone
        .getDefault()
        .getOffset(epochMillis) / 1000

@androidx.compose.runtime.Composable
internal actual fun SystemBackHandler(
    enabled: Boolean,
    onBack: () -> Unit,
) = androidx.activity.compose.BackHandler(enabled, onBack)
