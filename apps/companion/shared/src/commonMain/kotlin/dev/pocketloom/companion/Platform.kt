package dev.pocketloom.companion

/** Where the relay server is reachable from this platform's emulator/simulator by default. */
internal expect fun defaultServerUrl(): String

/** True on iOS: picks the iOS variants of the tab bar and of the permission prompt. */
internal expect val isIos: Boolean

/** Offset of the device time zone from UTC at [epochMillis], in seconds (console timestamps are local time). */
internal expect fun localOffsetSeconds(epochMillis: Long): Int

/** The system back gesture or button. Android only; iOS relies on the on-screen back buttons. */
@androidx.compose.runtime.Composable
internal expect fun SystemBackHandler(
    enabled: Boolean,
    onBack: () -> Unit,
)
