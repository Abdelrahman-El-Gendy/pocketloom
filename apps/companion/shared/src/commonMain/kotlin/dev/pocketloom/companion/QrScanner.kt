package dev.pocketloom.companion

import androidx.compose.runtime.Composable

/**
 * Full-screen camera view that reports every QR code it reads (possibly repeatedly while it stays in view).
 * The platform actual owns the camera permission flow. [onClose] is called when the user backs out.
 */
@Composable
public expect fun QrScanner(
    onScanned: (String) -> Unit,
    onClose: () -> Unit,
)
