package dev.pocketloom.companion

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

// Small building blocks of the handset chrome (Layer A). Every colour and font comes from PlTheme.

@Composable
internal fun PlText(
    text: String,
    style: TextStyle,
    modifier: Modifier = Modifier,
    color: Color = Pl.c.tx,
    maxLines: Int = Int.MAX_VALUE,
    align: TextAlign? = null,
    tabular: Boolean = false,
) {
    val base = if (tabular) style.copy(fontFeatureSettings = "tnum") else style
    BasicText(
        text,
        modifier,
        base.copy(color = color, textAlign = align ?: TextAlign.Unspecified),
        maxLines = maxLines,
        overflow = if (maxLines == Int.MAX_VALUE) TextOverflow.Clip else TextOverflow.Ellipsis,
    )
}

/** Clickable with the design's pressed feedback (a faint wash), no ripple. */
@Composable
internal fun Modifier.plClick(
    enabled: Boolean = true,
    shape: Shape = RectangleShape,
    pressed: Color = Pl.c.hov,
    role: Role? = Role.Button,
    onClick: () -> Unit,
): Modifier {
    val source = remember { MutableInteractionSource() }
    val down by source.collectIsPressedAsState()
    return this
        .clip(shape)
        .background(if (down && enabled) pressed else Color.Transparent)
        .clickable(source, indication = null, enabled = enabled, role = role, onClick = onClick)
}

internal enum class ButtonKind { Accent, Neutral }

/** Outlined button: 1px border, 4dp radius, no fill. */
@Composable
internal fun PlButton(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    kind: ButtonKind = ButtonKind.Accent,
    height: Dp = 48.dp,
    icon: PlIcon? = null,
    enabled: Boolean = true,
    small: Boolean = false,
) {
    val c = Pl.c
    val accent = kind == ButtonKind.Accent
    val shape = RoundedCornerShape(4.dp)
    Row(
        modifier
            .fillMaxWidth()
            .height(height)
            .alpha(if (enabled) 1f else 0.45f)
            .border(1.dp, if (accent) c.ac else c.dv, shape)
            .plClick(enabled, shape, if (accent) c.tint2 else c.hov, onClick = onClick),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val color = if (accent) c.act else c.tx
        if (icon != null) PlIconView(icon, color, size = if (small) 16.dp else 18.dp, strokeWidth = 1.6f)
        PlText(label, if (small) Pl.t.buttonSmall else Pl.t.button, color = color)
    }
}

/** Small bordered button used for Clear, Retry, Disconnect and similar. */
@Composable
internal fun PlSmallButton(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    color: Color = Pl.c.tx,
) {
    val shape = RoundedCornerShape(4.dp)
    Box(
        modifier
            .height(36.dp)
            .border(1.dp, Pl.c.dv, shape)
            .plClick(shape = shape, onClick = onClick)
            .padding(horizontal = 12.dp),
        contentAlignment = Alignment.Center,
    ) { PlText(label, Pl.t.body(13f), color = color) }
}

/** Text-only action in the accent colour (Cancel, Use a different email, Reconnect). */
@Composable
internal fun PlLink(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    style: TextStyle = Pl.t.body(),
) {
    Box(modifier.heightIn(min = 44.dp).plClick(onClick = onClick), contentAlignment = Alignment.CenterStart) {
        PlText(label, style, color = Pl.c.act)
    }
}

@Composable
internal fun BackButton(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier
            .offset(x = (-6).dp)
            .heightIn(min = 44.dp)
            .plClick(onClick = onClick)
            .padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        PlIconView(PlIcon.ChevronLeft, Pl.c.act, size = 22.dp, strokeWidth = 1.6f)
        PlText(label, Pl.t.body(), color = Pl.c.act)
    }
}

/** Caps label above a group (10.5, +0.1em). */
@Composable
internal fun Kicker(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = Pl.c.act,
) {
    PlText(text.uppercase(), Pl.t.kicker, modifier, color)
}

@Composable
internal fun HairLine(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().height(1.dp).background(Pl.c.dv))
}

@Composable
internal fun Tag(
    text: String,
    background: Color,
    foreground: Color,
    border: Color = Color.Transparent,
    modifier: Modifier = Modifier,
) {
    val shape = RoundedCornerShape(3.dp)
    Box(modifier.border(1.dp, border, shape).background(background, shape).padding(horizontal = 9.dp, vertical = 2.dp)) {
        PlText(text, Pl.t.body(11f), color = foreground)
    }
}

/** Outlined chip for capabilities. */
@Composable
internal fun Chip(text: String) {
    Box(Modifier.border(1.dp, Pl.c.ac, RoundedCornerShape(3.dp)).padding(horizontal = 10.dp, vertical = 4.dp)) {
        PlText(text, Pl.t.body(12f), color = Pl.c.act)
    }
}

/** Segmented control: 1px frame, the selected option carries an inset accent border. */
@Composable
internal fun <T> Segmented(
    options: List<Pair<T, String>>,
    selected: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
    height: Dp = 40.dp,
) {
    val c = Pl.c
    val shape = RoundedCornerShape(4.dp)
    Row(modifier.fillMaxWidth().clip(shape).border(1.dp, c.dv, shape)) {
        options.forEachIndexed { i, (value, label) ->
            val on = value == selected
            Box(
                Modifier
                    .weight(1f)
                    .height(height)
                    .then(if (i > 0) Modifier.leftDivider(c.dv) else Modifier)
                    .then(if (on) Modifier.border(1.dp, c.ac) else Modifier)
                    .plClick(role = Role.RadioButton) { onSelect(value) }
                    .semantics { stateDescription = if (on) "Selected" else "Not selected" },
                contentAlignment = Alignment.Center,
            ) { PlText(label, Pl.t.body(13f), color = if (on) c.act else c.tx) }
        }
    }
}

private fun Modifier.leftDivider(color: Color): Modifier =
    drawWithContent {
        drawContent()
        drawRect(color, size = Size(1.dp.toPx(), size.height))
    }

/** The design's switch: 44 x 26, 18dp knob. */
@Composable
internal fun PlSwitch(
    on: Boolean,
    modifier: Modifier = Modifier,
) {
    val c = Pl.c
    val x by animateDpAsState(if (on) 21.dp else 3.dp, tween(180))
    val shape = RoundedCornerShape(13.dp)
    Box(
        modifier
            .size(44.dp, 26.dp)
            .border(1.dp, if (on) c.ac else c.dv, shape)
            .background(if (on) c.tint2 else Color.Transparent, shape),
    ) {
        Box(Modifier.offset(x + 1.dp, 4.dp).size(18.dp).background(if (on) c.ac else c.mut, CircleShape))
    }
}

/** A row with a label and a switch (Settings). */
@Composable
internal fun SwitchRow(
    label: String,
    on: Boolean,
    onToggle: () -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 52.dp)
            .plClick(role = Role.Switch, onClick = onToggle)
            .semantics { stateDescription = if (on) "On" else "Off" }
            .padding(vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        PlText(label, Pl.t.body(14.5f), Modifier.weight(1f))
        PlSwitch(on)
    }
    HairLine()
}

/** Row with a leading icon, label, optional value and a chevron (Project hub). */
@Composable
internal fun ListRow(
    icon: PlIcon,
    label: String,
    value: String,
    onClick: () -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 56.dp)
            .plClick(onClick = onClick)
            .padding(vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        PlIconView(icon, Pl.c.tx, size = 20.dp)
        PlText(label, Pl.t.body(), Modifier.weight(1f))
        PlText(value, Pl.t.body(13f), color = Pl.c.mut, tabular = true)
        PlIconView(PlIcon.ChevronRight, Pl.c.mut, size = 18.dp)
    }
    HairLine()
}

@Composable
internal fun PlField(
    value: String,
    onChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
    keyboard: KeyboardOptions = KeyboardOptions.Default,
    height: Dp = 46.dp,
    textStyle: TextStyle = Pl.t.body(),
) {
    val c = Pl.c
    val shape = RoundedCornerShape(4.dp)
    BasicTextField(
        value,
        onChange,
        modifier.fillMaxWidth().height(height).border(1.dp, c.dv, shape),
        textStyle = textStyle.copy(color = c.tx),
        singleLine = true,
        keyboardOptions = keyboard,
        cursorBrush = SolidColor(c.ac),
        decorationBox = { inner ->
            Box(Modifier.padding(horizontal = 12.dp), contentAlignment = Alignment.CenterStart) {
                if (value.isEmpty()) PlText(placeholder, textStyle, color = c.mut)
                inner()
            }
        },
    )
}

/** A circle that fades in and out: the "live" marker. */
@Composable
internal fun PulseDot(size: Dp = 7.dp) {
    val t = rememberInfiniteTransition()
    val a by t.animateFloat(1f, 0.3f, infiniteRepeatable(tween(800, easing = LinearEasing), RepeatMode.Reverse))
    Box(Modifier.size(size).alpha(a).background(Pl.c.thr, CircleShape))
}

@Composable
internal fun Spinner(size: Dp = 20.dp) {
    val c = Pl.c
    val t = rememberInfiniteTransition()
    val angle by t.animateFloat(0f, 360f, infiniteRepeatable(tween(800, easing = LinearEasing)))
    Canvas(Modifier.size(size)) {
        val w = 1.5.dp.toPx()
        val s = Stroke(w, cap = StrokeCap.Round)
        val inset = w / 2
        val arcSize = Size(this.size.width - w, this.size.height - w)
        val topLeft = Offset(inset, inset)
        drawArc(c.dv, 0f, 360f, false, topLeft, arcSize, style = s)
        rotate(angle) { drawArc(c.ac, -90f, 90f, false, topLeft, arcSize, style = s) }
    }
}

/** Done (check in a ring), active (spinner) or pending (small hollow dot): the step marker of Connecting and Export. */
@Composable
internal fun StepMarker(
    state: StepState,
    box: Dp,
) {
    val c = Pl.c
    Box(Modifier.size(box), contentAlignment = Alignment.Center) {
        when (state) {
            StepState.Done ->
                Box(Modifier.size(box - 2.dp).border(1.dp, c.ac, CircleShape), contentAlignment = Alignment.Center) {
                    PlIconView(PlIcon.Check, c.act, size = box - 11.dp, strokeWidth = 2.2f)
                }
            StepState.Active -> Spinner(box - 4.dp)
            StepState.Pending -> Box(Modifier.size(9.dp).border(1.dp, c.mut, CircleShape))
        }
    }
}

/** The dashed outline of "Show layout bounds". */
internal fun Modifier.dashedBounds(color: Color): Modifier =
    drawWithContent {
        drawContent()
        drawRect(color, style = Stroke(1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))))
    }

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ChipRow(items: List<String>) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        items.forEach { Chip(it) }
    }
}

@Composable
internal fun ScreenTitle(
    text: String,
    modifier: Modifier = Modifier,
    style: TextStyle = Pl.t.h1,
) {
    PlText(text, style, modifier)
}

/** The design's placeholder texture: 1px diagonal lines every 7px (135 degrees). */
internal fun Modifier.hatched(color: Color): Modifier =
    clipToBounds().drawWithContent {
        val step = 7.dp.toPx() * 1.4142135f
        val w = 1.dp.toPx()
        var s = 0f
        while (s < size.width + size.height) {
            drawLine(color, Offset(s, 0f), Offset(s - size.height, size.height), w)
            s += step
        }
        drawContent()
    }

/** Page body: scrolls, with the design's 20dp side padding. */
@Composable
internal fun ScreenScroll(
    modifier: Modifier = Modifier,
    horizontal: Dp = 20.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier
            .fillMaxWidth()
            .fillMaxHeight()
            .verticalScroll(rememberScrollState())
            .padding(start = horizontal, end = horizontal, bottom = 24.dp),
        content = content,
    )
}
