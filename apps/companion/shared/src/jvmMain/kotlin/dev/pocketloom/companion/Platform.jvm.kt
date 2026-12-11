package dev.pocketloom.companion

internal actual fun defaultServerUrl(): String = "http://localhost:8081"

internal actual val isIos: Boolean = false

internal actual fun localOffsetSeconds(epochMillis: Long): Int =
    java.util.TimeZone
        .getDefault()
        .getOffset(epochMillis) / 1000

@androidx.compose.runtime.Composable
internal actual fun SystemBackHandler(
    enabled: Boolean,
    onBack: () -> Unit,
) = Unit
