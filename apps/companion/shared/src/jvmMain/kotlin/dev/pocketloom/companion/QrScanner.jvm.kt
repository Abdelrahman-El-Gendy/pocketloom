package dev.pocketloom.companion

import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable

/** Host-side stand-in (tests only): there is no camera on the JVM target. */
@Composable
public actual fun QrScanner(
    onScanned: (String) -> Unit,
    onClose: () -> Unit,
) {
    Column {
        PlText("QR scanning is not available on this platform.", Pl.t.body())
        PlLink("Close", onClose)
    }
}
