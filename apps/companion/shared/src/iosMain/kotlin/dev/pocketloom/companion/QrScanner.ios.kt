package dev.pocketloom.companion

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.interop.UIKitView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.cinterop.ExperimentalForeignApi
import platform.AVFoundation.AVAuthorizationStatusAuthorized
import platform.AVFoundation.AVAuthorizationStatusDenied
import platform.AVFoundation.AVAuthorizationStatusNotDetermined
import platform.AVFoundation.AVAuthorizationStatusRestricted
import platform.AVFoundation.AVCaptureConnection
import platform.AVFoundation.AVCaptureDevice
import platform.AVFoundation.AVCaptureDeviceInput
import platform.AVFoundation.AVCaptureMetadataOutput
import platform.AVFoundation.AVCaptureMetadataOutputObjectsDelegateProtocol
import platform.AVFoundation.AVCaptureOutput
import platform.AVFoundation.AVCaptureSession
import platform.AVFoundation.AVCaptureVideoPreviewLayer
import platform.AVFoundation.AVLayerVideoGravityResizeAspectFill
import platform.AVFoundation.AVMediaTypeVideo
import platform.AVFoundation.AVMetadataMachineReadableCodeObject
import platform.AVFoundation.AVMetadataObjectTypeQRCode
import platform.AVFoundation.authorizationStatusForMediaType
import platform.AVFoundation.requestAccessForMediaType
import platform.Foundation.NSURL
import platform.UIKit.UIApplication
import platform.UIKit.UIApplicationOpenSettingsURLString
import platform.UIKit.UIView
import platform.darwin.NSObject
import platform.darwin.dispatch_get_main_queue

private enum class CameraAccess { Unknown, Granted, Denied }

/** AVFoundation QR scanner. The simulator has no camera, in which case the user is told to type the code. */
@OptIn(ExperimentalForeignApi::class)
@Composable
public actual fun QrScanner(
    onScanned: (String) -> Unit,
    onClose: () -> Unit,
) {
    fun status() =
        when (AVCaptureDevice.authorizationStatusForMediaType(AVMediaTypeVideo)) {
            AVAuthorizationStatusAuthorized -> CameraAccess.Granted
            AVAuthorizationStatusDenied, AVAuthorizationStatusRestricted -> CameraAccess.Denied
            AVAuthorizationStatusNotDetermined -> CameraAccess.Unknown
            else -> CameraAccess.Denied
        }
    var access by remember { mutableStateOf(status()) }
    LaunchedEffect(access) {
        if (access == CameraAccess.Unknown) {
            AVCaptureDevice.requestAccessForMediaType(AVMediaTypeVideo) { ok ->
                access =
                    if (ok) CameraAccess.Granted else CameraAccess.Denied
            }
        }
    }
    Box(Modifier.fillMaxSize().testTag("qr-scanner")) {
        when (access) {
            CameraAccess.Granted -> CameraView(onScanned)
            CameraAccess.Unknown -> Unit
            CameraAccess.Denied ->
                Column(
                    Modifier.align(Alignment.Center).safeDrawingPadding().padding(24.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    PlText(
                        "Camera access is needed to scan the code in the editor. You can also type the code instead.",
                        Pl.t.body(13f),
                        color = PlOverlay.onViewfinder,
                    )
                    PlButton("Open settings", {
                        NSURL
                            .URLWithString(
                                UIApplicationOpenSettingsURLString,
                            )?.let { UIApplication.sharedApplication.openURL(it, emptyMap<Any?, Any?>(), null) }
                    }, height = 40.dp, small = true)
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

@OptIn(ExperimentalForeignApi::class)
private class ScanDelegate(
    private val onText: (String) -> Unit,
) : NSObject(),
    AVCaptureMetadataOutputObjectsDelegateProtocol {
    override fun captureOutput(
        output: AVCaptureOutput,
        didOutputMetadataObjects: List<*>,
        fromConnection: AVCaptureConnection,
    ) {
        didOutputMetadataObjects
            .filterIsInstance<AVMetadataMachineReadableCodeObject>()
            .firstNotNullOfOrNull { it.stringValue }
            ?.let(onText)
    }
}

@OptIn(ExperimentalForeignApi::class)
@Composable
private fun CameraView(onScanned: (String) -> Unit) {
    val session = remember { AVCaptureSession() }
    val delegate = remember { ScanDelegate(onScanned) }
    val layer = remember { AVCaptureVideoPreviewLayer(session = session).also { it.videoGravity = AVLayerVideoGravityResizeAspectFill } }
    var available by remember { mutableStateOf(true) }
    DisposableEffect(session) {
        val device = AVCaptureDevice.defaultDeviceWithMediaType(AVMediaTypeVideo)
        val input = device?.let { AVCaptureDeviceInput.deviceInputWithDevice(it, null) }
        val output = AVCaptureMetadataOutput()
        if (input != null && session.canAddInput(input) && session.canAddOutput(output)) {
            session.addInput(input)
            session.addOutput(output)
            output.setMetadataObjectsDelegate(delegate, dispatch_get_main_queue())
            output.metadataObjectTypes = listOf(AVMetadataObjectTypeQRCode)
            session.startRunning()
        } else {
            available = false
        }
        onDispose { if (session.running) session.stopRunning() }
    }
    if (!available) {
        Box(Modifier.fillMaxSize()) {
            PlText(
                "No camera is available here (the iOS simulator has none). Type the code instead.",
                Pl.t.body(13f),
                Modifier.align(Alignment.Center).padding(24.dp),
                color = PlOverlay.onViewfinder,
                align = TextAlign.Center,
            )
        }
        return
    }
    UIKitView(
        factory = { UIView().also { it.layer.addSublayer(layer) } },
        modifier = Modifier.fillMaxSize(),
        onResize = { view, rect ->
            layer.frame = rect
            view.layer.frame = rect
        },
    )
}
