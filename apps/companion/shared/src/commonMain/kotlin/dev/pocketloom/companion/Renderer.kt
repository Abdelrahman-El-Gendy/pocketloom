package dev.pocketloom.companion

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Dev menu > Show layout bounds: every rendered node gets a dashed outline. */
internal val LocalShowBounds = compositionLocalOf { false }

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
    val env = rt.env()
    val pad = node.number("padding").toInt().dp
    when (node.type) {
        "Column", "List" ->
            Column(Modifier.padding(pad), verticalArrangement = Arrangement.spacedBy(node.number("gap", 8.0).dp)) {
                node.children.forEach { PpmNodeView(it, rt) }
            }
        "Row" ->
            Row(Modifier.padding(pad), horizontalArrangement = Arrangement.spacedBy(node.number("gap", 8.0).dp)) {
                node.children.forEach { PpmNodeView(it, rt) }
            }
        "Box" -> Box(Modifier.padding(pad)) { node.children.forEach { PpmNodeView(it, rt) } }
        "Card" ->
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(pad.coerceAtLeast(12.dp))) { node.children.forEach { PpmNodeView(it, rt) } }
            }
        "Text" -> Text(Expr.text(node.string("text"), env), fontSize = node.number("size", 16.0).sp)
        "TopAppBar" ->
            Text(
                Expr.text(node.string("title"), env),
                fontSize = 22.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(vertical = 12.dp),
            )
        "Button" -> {
            val onClick = { rt.run(node.events["onClick"]) }
            val label: @Composable () -> Unit = { Text(Expr.text(node.string("label"), env)) }
            when (node.string("variant", "filled")) {
                "outlined" -> OutlinedButton(onClick = onClick) { label() }
                "text" -> TextButton(onClick = onClick) { label() }
                else -> Button(onClick = onClick) { label() }
            }
        }
        "TextField" -> {
            var v by remember(node.id) { mutableStateOf(node.string("value")) }
            OutlinedTextField(value = v, onValueChange = { v = it }, placeholder = { Text(Expr.text(node.string("placeholder"), env)) })
        }
        "Switch" -> {
            var on by remember(node.id) { mutableStateOf(node.bool("checked")) }
            Switch(checked = on, onCheckedChange = { on = it })
        }
        "Spacer" -> Spacer(Modifier.size(node.number("size", 8.0).dp))
        "Divider" -> HorizontalDivider()
        else -> Text("[${node.type}]", color = MaterialTheme.colorScheme.outline)
    }
}
