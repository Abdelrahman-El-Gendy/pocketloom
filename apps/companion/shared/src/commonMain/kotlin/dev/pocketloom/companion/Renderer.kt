package dev.pocketloom.companion

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Dev menu > Show layout bounds: every rendered node gets a dashed outline. */
internal val LocalShowBounds = compositionLocalOf { false }

/** The list row the node is drawn for (field name to value), empty outside a bound List. */
internal val LocalItem = compositionLocalOf<Map<String, Any>> { emptyMap() }

/** The key of the Form the node sits inside, or null. */
internal val LocalForm = compositionLocalOf<String?> { null }

@Composable
internal fun PpmNodeView(
    node: PpmNode,
    rt: AppRuntime,
) {
    if (LocalShowBounds.current) {
        Box(Modifier.dashedBounds(MaterialTheme.colorScheme.primary)) { PpmNodeBody(node, rt) }
    } else {
        PpmNodeBody(node, rt)
    }
}

@Composable
private fun PpmNodeBody(
    node: PpmNode,
    rt: AppRuntime,
) {
    val item = LocalItem.current
    val env = rt.env() + item.mapKeys { "item.${it.key}" }
    val spacing = rt.doc.spacing
    val pad = (node.number("padding") * spacing).dp
    val gap = (node.number("gap", 8.0) * spacing).dp
    val family =
        when (rt.doc.fontFamily) {
            "serif" -> FontFamily.Serif
            "mono" -> FontFamily.Monospace
            else -> FontFamily.Default
        }
    when (node.type) {
        "List" -> {
            val rows =
                node
                    .string("source")
                    .takeIf { it.isNotEmpty() }
                    ?.let { rt.doc.collection(it) }
                    ?.rows
            val template = node.children.firstOrNull()
            if (rows != null && template != null) {
                // The first child is the row template, drawn once per row with that row's values.
                Column(Modifier.padding(pad), verticalArrangement = Arrangement.spacedBy(gap)) {
                    rows.forEach { row -> CompositionLocalProvider(LocalItem provides row) { PpmNodeView(template, rt) } }
                }
            } else {
                Column(Modifier.padding(pad), verticalArrangement = Arrangement.spacedBy(gap)) {
                    node.children.forEach { PpmNodeView(it, rt) }
                }
            }
        }
        "Column" ->
            Column(Modifier.padding(pad), verticalArrangement = Arrangement.spacedBy(gap)) {
                node.children.forEach { PpmNodeView(it, rt) }
            }
        "Row" ->
            Row(Modifier.padding(pad), horizontalArrangement = Arrangement.spacedBy(gap)) {
                node.children.forEach { PpmNodeView(it, rt) }
            }
        "Form" -> {
            val key = node.string("key").takeIf { it.isNotEmpty() }
            CompositionLocalProvider(LocalForm provides key) {
                Column(Modifier.padding(pad), verticalArrangement = Arrangement.spacedBy(gap)) {
                    node.children.forEach { PpmNodeView(it, rt) }
                }
            }
        }
        "Box" -> Box(Modifier.padding(pad)) { node.children.forEach { PpmNodeView(it, rt) } }
        "Card" ->
            Card(Modifier.fillMaxWidth(), elevation = CardDefaults.cardElevation(defaultElevation = rt.doc.elevation.dp)) {
                Column(Modifier.padding(pad.coerceAtLeast(12.dp * spacing.toFloat()))) { node.children.forEach { PpmNodeView(it, rt) } }
            }
        "Text" ->
            Text(
                Expr.text(node.string("text"), env),
                fontSize = (node.number("size", 16.0) * rt.doc.textScale).sp,
                fontFamily = family,
            )
        "TopAppBar" ->
            Text(
                Expr.text(node.string("title"), env),
                fontSize = 22.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(vertical = 12.dp),
            )
        "Button" -> {
            val form = LocalForm.current
            val submits = node.bool("submit") && form != null
            val onClick: () -> Unit = if (submits) ({ rt.submit(form.orEmpty()) }) else ({ rt.run(node.events["onClick"], item) })
            val enabled = !submits || rt.formValid(form.orEmpty())
            val label: @Composable () -> Unit = { Text(Expr.text(node.string("label"), env)) }
            when (node.string("variant", "filled")) {
                "outlined" -> OutlinedButton(onClick = onClick, enabled = enabled) { label() }
                "text" -> TextButton(onClick = onClick, enabled = enabled) { label() }
                else -> Button(onClick = onClick, enabled = enabled) { label() }
            }
        }
        "TextField" -> {
            val form = LocalForm.current
            val name = node.string("field")
            val placeholder: @Composable () -> Unit = { Text(Expr.text(node.string("placeholder"), env)) }
            if (form != null && name.isNotEmpty()) {
                // Inside a Form the text lives in the runtime, so expressions and the form's validity can read it.
                val field = FormField(name, node)
                val error = rt.fieldError(form, field)
                val keyboard = node.string("keyboard", "text")
                OutlinedTextField(
                    value = rt.fieldText(form, field),
                    onValueChange = { rt.setField(form, field, it) },
                    placeholder = placeholder,
                    singleLine = true,
                    isError = error.isNotEmpty(),
                    supportingText = if (error.isNotEmpty()) ({ Text(error) }) else null,
                    visualTransformation = if (keyboard == "password") PasswordVisualTransformation() else VisualTransformation.None,
                    keyboardOptions =
                        KeyboardOptions(
                            keyboardType =
                                when (keyboard) {
                                    "email" -> KeyboardType.Email
                                    "number" -> KeyboardType.Decimal
                                    "password" -> KeyboardType.Password
                                    else -> KeyboardType.Text
                                },
                        ),
                )
            } else {
                var v by remember(node.id) { mutableStateOf(node.string("value")) }
                OutlinedTextField(value = v, onValueChange = { v = it }, placeholder = placeholder)
            }
        }
        "Switch" -> {
            var on by remember(node.id) { mutableStateOf(node.bool("checked")) }
            Switch(checked = on, onCheckedChange = { on = it })
        }
        "Spacer" -> Spacer(Modifier.size((node.number("size", 8.0) * spacing).dp))
        "Divider" -> HorizontalDivider()
        else -> Text("[${node.type}]", color = MaterialTheme.colorScheme.outline)
    }
}
