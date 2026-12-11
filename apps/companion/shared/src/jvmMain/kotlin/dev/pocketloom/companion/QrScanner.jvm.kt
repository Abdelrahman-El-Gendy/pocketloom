package dev.pocketloom.companion

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable

/** Host-side stand-in (tests only): there is no camera on the JVM target. */
@Composable
public actual fun QrScanner(
    onScanned: (String) -> Unit,
    onClose: () -> Unit,
) {
    Column {
        Text("QR scanning is not available on this platform.")
        TextButton(onClick = onClose) { Text("Close") }
    }
}
