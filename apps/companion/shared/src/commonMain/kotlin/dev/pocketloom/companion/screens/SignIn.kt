package dev.pocketloom.companion

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp

/** The brand mark: a handset outline with two warp lines and three amber weft lines. */
@Composable
private fun BrandMark() {
    val c = Pl.c
    Canvas(Modifier.size(44.dp, 62.dp)) {
        val w = 1.5.dp.toPx()
        drawRoundRect(
            c.ac,
            cornerRadius =
                androidx.compose.ui.geometry
                    .CornerRadius(10.dp.toPx()),
            style =
                androidx.compose.ui.graphics.drawscope
                    .Stroke(w),
        )
        listOf(14f, 27f).forEach { x ->
            drawLine(c.ac, Offset(x.dp.toPx(), 8.dp.toPx()), Offset(x.dp.toPx(), size.height - 8.dp.toPx()), 1.dp.toPx())
        }
        listOf(20f, 32f, 44f).forEach { y ->
            drawLine(c.thr, Offset(7.dp.toPx(), y.dp.toPx()), Offset(size.width - 7.dp.toPx(), y.dp.toPx()), 1.dp.toPx())
        }
    }
}

@Composable
internal fun SignInScreen(state: CompanionState) {
    var email by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var sent by remember { mutableStateOf(false) }
    val c = Pl.c
    val t = Pl.t
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .heightIn(min = maxHeight)
                .padding(horizontal = 28.dp),
        ) {
            Column(Modifier.padding(top = 64.dp), verticalArrangement = Arrangement.spacedBy(18.dp)) {
                BrandMark()
                Column {
                    PlText("Pocketloom", t.brand)
                    PlText("Design it. Weave it. Ship it.", t.italic(), Modifier.padding(top = 8.dp), color = c.mut)
                }
            }
            HairLine(Modifier.padding(top = 32.dp, bottom = 28.dp))
            if (!sent) {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        PlText("Work email", t.body(12f), color = c.mut)
                        PlField(
                            email,
                            {
                                email = it
                                error = null
                            },
                            "you@studio.com",
                            Modifier.testTag(TAG_EMAIL),
                            KeyboardOptions(keyboardType = KeyboardType.Email),
                        )
                    }
                    error?.let { PlText(it, t.body(13f), Modifier.padding(top = 0.dp).testTag(TAG_EMAIL_ERROR), color = c.err) }
                    PlButton("Send magic link", {
                        // TODO(auth): no server call yet; the link is not really sent.
                        val e = emailError(email)
                        if (e == null) sent = true else error = e
                    }, Modifier.testTag(TAG_SEND_LINK), icon = PlIcon.Mail)
                    Row(
                        Modifier.padding(vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        HairLine(Modifier.weight(1f))
                        PlText("or", t.body(12f), color = c.mut)
                        HairLine(Modifier.weight(1f))
                    }
                    PlButton("Continue with Google", { state.signIn() }, kind = ButtonKind.Neutral)
                    PlButton("Continue with GitHub", { state.signIn() }, kind = ButtonKind.Neutral)
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Kicker("Link sent")
                    PlText("Check your inbox", t.h2)
                    val text =
                        androidx.compose.ui.text.buildAnnotatedString {
                            append("We sent a sign-in link to ")
                            withStyle(
                                androidx.compose.ui.text
                                    .SpanStyle(color = c.tx),
                            ) { append(email.trim()) }
                            append(". It expires in 15 minutes.")
                        }
                    androidx.compose.foundation.text
                        .BasicText(text, style = t.body().copy(color = c.mut))
                    PlButton("Open mail app", { state.signIn() }, Modifier.padding(top = 6.dp).testTag(TAG_OPEN_MAIL))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                        PlLink("Use a different email", { sent = false }, style = t.body().copy(textDecoration = TextDecoration.Underline))
                    }
                }
            }
            Spacer(Modifier.weight(1f))
            val terms =
                androidx.compose.ui.text.buildAnnotatedString {
                    append("By continuing you agree to the ")
                    withStyle(
                        androidx.compose.ui.text
                            .SpanStyle(textDecoration = TextDecoration.Underline),
                    ) { append("Terms") }
                    append(" and ")
                    withStyle(
                        androidx.compose.ui.text
                            .SpanStyle(textDecoration = TextDecoration.Underline),
                    ) { append("Privacy Policy") }
                    append(".")
                }
            androidx.compose.foundation.text.BasicText(
                terms,
                Modifier.fillMaxWidth().padding(top = 24.dp, bottom = 12.dp),
                style = t.body(11.5f).copy(color = c.mut, textAlign = TextAlign.Center),
            )
        }
    }
}

internal const val TAG_EMAIL: String = "email-field"
internal const val TAG_EMAIL_ERROR: String = "email-error"
internal const val TAG_SEND_LINK: String = "send-link"
internal const val TAG_OPEN_MAIL: String = "open-mail"
