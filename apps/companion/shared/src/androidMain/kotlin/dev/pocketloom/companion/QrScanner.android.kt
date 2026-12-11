package dev.pocketloom.companion

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.ImageAnalysis
import androidx.camera.mlkit.vision.MlKitAnalyzer
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode

private enum class CameraAccess { Unknown, Granted, Denied, DeniedForever }

/**
 * CameraX preview + ML Kit QR detection through `MlKitAnalyzer` (it maps coordinates and threads for us).
 * Permission flow: check at composition time (never cached across launches), ask once, and after a
 * permanent denial offer the app settings page, the only way to recover.
 */
@Composable
public actual fun QrScanner(
    onScanned: (String) -> Unit,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val activity = LocalActivity.current

    fun granted() = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    var access by remember { mutableStateOf(if (granted()) CameraAccess.Granted else CameraAccess.Unknown) }
    val launcher =
        rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
            access =
                when {
                    ok -> CameraAccess.Granted
                    activity != null &&
                        !activity.shouldShowRequestPermissionRationale(
                            Manifest.permission.CAMERA,
                        ) -> CameraAccess.DeniedForever
                    else -> CameraAccess.Denied
                }
        }
    // Re-check on return from settings; ask once on first show.
    DisposableEffect(Unit) {
        if (access == CameraAccess.Unknown) launcher.launch(Manifest.permission.CAMERA)
        onDispose { }
    }
    Box(Modifier.fillMaxSize().testTag("qr-scanner")) {
        when (access) {
            CameraAccess.Granted -> Preview(onScanned)
            CameraAccess.Unknown -> Unit
            else ->
                Column(
                    Modifier.align(Alignment.Center).safeDrawingPadding().padding(24.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    PlText(
                        "Camera access is needed to scan the code in the editor. You can also type the code instead.",
                        Pl.t.body(13f),
                        color = PlOverlay.onViewfinder,
                    )
                    if (access == CameraAccess.DeniedForever) {
                        PlButton("Open settings", {
                            context.startActivity(
                                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
                                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                            )
                        }, height = 40.dp, small = true)
                    } else {
                        PlButton("Allow camera", { launcher.launch(Manifest.permission.CAMERA) }, height = 40.dp, small = true)
                    }
                }
        }
        PlText(
            "Close",
            Pl.t.body(13f),
            Modifier
                .align(Alignment.TopEnd)
                .safeDrawingPadding()
                .testTag("qr-close")
                .padding(12.dp)
                .plClick(onClick = onClose),
            color = PlOverlay.onViewfinder,
        )
    }
}

@Composable
private fun Preview(onScanned: (String) -> Unit) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val controller = remember { LifecycleCameraController(context) }
    DisposableEffect(controller, lifecycleOwner) {
        val executor = ContextCompat.getMainExecutor(context)
        val scanner =
            BarcodeScanning.getClient(
                BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build(),
            )
        controller.setImageAnalysisAnalyzer(
            executor,
            MlKitAnalyzer(listOf(scanner), ImageAnalysis.COORDINATE_SYSTEM_VIEW_REFERENCED, executor) { result ->
                result?.getValue(scanner)?.firstNotNullOfOrNull { it.rawValue }?.let(onScanned)
            },
        )
        controller.bindToLifecycle(lifecycleOwner)
        onDispose {
            controller.clearImageAnalysisAnalyzer()
            controller.unbind()
            scanner.close()
        }
    }
    AndroidView(factory = { PreviewView(it).also { v -> v.controller = controller } }, modifier = Modifier.fillMaxSize())
}
