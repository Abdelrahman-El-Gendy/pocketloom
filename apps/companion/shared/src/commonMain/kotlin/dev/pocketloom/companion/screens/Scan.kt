package dev.pocketloom.companion

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal const val TAG_VIEWFINDER: String = "viewfinder"

/** Amber corner brackets and a sweeping scan line over the camera feed (or the placeholder). */
@Composable
private fun ViewfinderFrame() {
    val t = rememberInfiniteTransition()
    val line by t.animateFloat(0.10f, 0.86f, infiniteRepeatable(tween(1300), RepeatMode.Reverse))
    Canvas(Modifier.size(180.dp)) {
        val arm = 28.dp.toPx()
        val w = 2.dp.toPx()
        val amber = PlOverlay.amber
        val r = size.width
        val h = size.height

        fun corner(
            x: Float,
            y: Float,
            dx: Float,
            dy: Float,
        ) {
            drawLine(amber, Offset(x, y + w / 2 * dy), Offset(x + arm * dx, y + w / 2 * dy), w)
            drawLine(amber, Offset(x + w / 2 * dx, y), Offset(x + w / 2 * dx, y + arm * dy), w)
        }
        corner(0f, 0f, 1f, 1f)
        corner(r, 0f, -1f, 1f)
        corner(0f, h, 1f, -1f)
        corner(r, h, -1f, -1f)
        drawLine(amber.copy(alpha = 0.8f), Offset(10.dp.toPx(), h * line), Offset(r - 10.dp.toPx(), h * line), 1.dp.toPx())
    }
}

@Composable
private fun CodeBoxes(
    code: String,
    onChange: (String) -> Unit,
) {
    val c = Pl.c
    Box(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            repeat(6) { i ->
                Box(
                    Modifier
                        .weight(1f)
                        .height(54.dp)
                        .border(1.dp, if (i == code.length) c.ac else c.dv, RoundedCornerShape(4.dp)),
                    contentAlignment = Alignment.Center,
                ) { PlText(code.getOrNull(i)?.toString().orEmpty(), Pl.t.mono(22f, FontWeight.Medium)) }
            }
        }
        // The real input sits invisibly over the boxes, like the design's hidden input.
        BasicTextField(
            code,
            { onChange(it.uppercase().filter { ch -> ch in 'A'..'Z' || ch in '0'..'9' }.take(6)) },
            Modifier.matchParentSize().testTag(TAG_CODE),
            textStyle = Pl.t.mono(16f).copy(color = Color.Transparent),
            singleLine = true,
            cursorBrush = SolidColor(Color.Transparent),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, keyboardType = KeyboardType.Ascii),
        )
    }
}

@Composable
internal fun ScanScreen(state: CompanionState) {
    val c = Pl.c
    val t = Pl.t
    ScreenScroll {
        ScreenTitle("Preview", Modifier.padding(top = 14.dp, bottom = 6.dp))
        PlText(
            "In the editor, choose Preview on device, then point the camera at the code.",
            t.body(14f),
            Modifier.padding(bottom = 18.dp),
            color = c.mut,
        )
        val shape = RoundedCornerShape(6.dp)
        Box(
            Modifier
                .fillMaxWidth()
                .height(290.dp)
                .clip(shape)
                .background(PlOverlay.viewfinder)
                .testTag(TAG_SCAN)
                .then(if (state.cameraOn) Modifier else Modifier.plClick(pressed = Color.Transparent) { state.cameraOn = true }),
            contentAlignment = Alignment.Center,
        ) {
            if (state.cameraOn) {
                QrScanner(onScanned = { state.pair(it) }, onClose = { state.cameraOn = false })
            } else {
                Box(Modifier.fillMaxSize().hatched(PlOverlay.viewfinderHatch))
            }
            ViewfinderFrame()
            if (!state.cameraOn) {
                PlText(
                    "camera feed · tap to scan",
                    t.mono(10.5f),
                    Modifier.align(Alignment.BottomCenter).padding(bottom = 12.dp),
                    color = PlOverlay.viewfinderCaption,
                    align = TextAlign.Center,
                )
            }
        }
        Kicker("Or enter the 6-character code", Modifier.padding(top = 24.dp, bottom = 10.dp))
        CodeBoxes(state.code, { state.code = it })
        PlText("Codes expire after 10 minutes.", t.body(12f), Modifier.padding(top = 8.dp), color = c.mut)
        PlButton(
            "Connect",
            { state.connect(state.server, state.code) },
            Modifier.padding(top = 14.dp),
            enabled = state.code.length == 6,
        )
        state.pairingError?.let { PlText(it, t.body(13f), Modifier.padding(top = 10.dp).testTag(TAG_PAIRING_ERROR), color = c.err) }
        if (state.recents.isNotEmpty()) {
            Kicker("Recent sessions", Modifier.padding(top = 26.dp, bottom = 4.dp))
            state.recents.take(3).forEach { r ->
                Row(
                    Modifier
                        .fillMaxWidth()
                        .heightIn(min = 56.dp)
                        .plClick { state.connect(r.server, r.code) }
                        .padding(vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Column(Modifier.weight(1f)) {
                        PlText(r.project, t.body())
                        PlText("${r.editor} · ${state.ageOf(r)}", t.body(12f), color = c.mut)
                    }
                    PlText("Reconnect", t.buttonSmall.copy(fontSize = 15.sp), color = c.act)
                }
                HairLine()
            }
        }
        Kicker("Server", Modifier.padding(top = 26.dp, bottom = 8.dp))
        PlField(state.server, { state.server = it }, "http://host:port", height = 40.dp, textStyle = t.mono(12f))
    }
}

@Composable
internal fun ConnectingScreen(state: CompanionState) {
    val c = Pl.c
    val t = Pl.t
    val session = state.session
    val step = connectionStep(session)
    val live = session as? Session.Live
    val host = hostOf(state.server)
    val style = if (isIos) "iOS adaptive style" else "Android adaptive style"
    val steps = connectSteps(step, host, live?.doc, style)
    val connected = step >= CONNECT_STEPS
    Column(Modifier.fillMaxSize().padding(horizontal = 24.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.Top) {
        PlLink("Cancel", { state.disconnect() })
        val code = state.code
        val shown = if (code.length == 6) code.take(3) + "-" + code.drop(3) else code
        Row(Modifier.padding(top = 24.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Kicker("Session")
            PlText(shown, t.mono(10.5f), color = c.act)
        }
        ScreenTitle(
            if (connected) "Connected to ${live?.doc?.name ?: "the editor"}" else "Connecting to the editor",
            Modifier.padding(top = 8.dp, bottom = 26.dp).testTag(TAG_CONNECT_TITLE),
            t.h1Compact,
        )
        steps.forEach { st ->
            HairLine()
            Row(
                Modifier.fillMaxWidth().padding(vertical = 14.dp),
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                StepMarker(st.state, 24.dp)
                Column(
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                    modifier =
                        Modifier.alpha(
                            if (st.state ==
                                StepState.Pending
                            ) {
                                0.5f
                            } else {
                                1f
                            },
                        ),
                ) {
                    PlText(st.label, t.body())
                    PlText(st.detail, t.body(12.5f), color = c.mut)
                }
            }
        }
        if (connected && live != null) {
            Column(
                Modifier
                    .fillMaxWidth()
                    .padding(top = 18.dp)
                    .border(1.dp, c.dv, RoundedCornerShape(4.dp))
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PulseDot(8.dp)
                    PlText("Connected to $host", t.body(13f))
                }
                // The relay messages carry no timestamp, so there is no honest "edit to handset" latency to show yet.
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    PlText("Revision", t.body(13f), color = c.mut)
                    PlText(live.rev.toString(), t.body(13f), tabular = true)
                }
                PlText(
                    "Edits stream to this phone as you make them. Tap the Live bar to open the developer menu.",
                    t.body(13f),
                    color = c.mut,
                )
            }
            PlButton("Open preview", { state.router.go(Route.Preview) }, Modifier.padding(top = 16.dp).testTag(TAG_OPEN_PREVIEW))
        }
    }
}

internal const val TAG_CONNECT_TITLE: String = "connect-title"
internal const val TAG_OPEN_PREVIEW: String = "open-preview"
