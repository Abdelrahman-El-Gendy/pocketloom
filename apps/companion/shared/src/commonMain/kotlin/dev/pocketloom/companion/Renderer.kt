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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal class Navigator(
    start: String,
) {
    private val stack = mutableListOf(start)
    var current by mutableStateOf(start)
        private set

    fun navigate(screenId: String) {
        stack.add(screenId)
        current = screenId
    }

    fun back() {
        if (stack.size > 1) {
            stack.removeAt(stack.lastIndex)
            current = stack.last()
        }
    }
}

private fun run(
    actions: List<PpmAction>?,
    nav: Navigator,
) {
    actions.orEmpty().forEach {
        when (it) {
            is PpmAction.Navigate -> nav.navigate(it.toScreenId)
            PpmAction.GoBack -> nav.back()
            is PpmAction.Unsupported -> Unit // capabilities/state actions are not interpreted in Phase 0
        }
    }
}

@Composable
internal fun PpmNodeView(
    node: PpmNode,
    nav: Navigator,
) {
    val pad = node.number("padding").toInt().dp
    when (node.type) {
        "Column", "List" ->
            Column(Modifier.padding(pad), verticalArrangement = Arrangement.spacedBy(node.number("gap", 8.0).dp)) {
                node.children.forEach { PpmNodeView(it, nav) }
            }
        "Row" ->
            Row(Modifier.padding(pad), horizontalArrangement = Arrangement.spacedBy(node.number("gap", 8.0).dp)) {
                node.children.forEach { PpmNodeView(it, nav) }
            }
        "Box" -> Box(Modifier.padding(pad)) { node.children.forEach { PpmNodeView(it, nav) } }
        "Card" ->
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(pad.coerceAtLeast(12.dp))) { node.children.forEach { PpmNodeView(it, nav) } }
            }
        "Text" -> Text(node.string("text"), fontSize = node.number("size", 16.0).sp)
        "TopAppBar" ->
            Text(
                node.string("title"),
                fontSize = 22.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(vertical = 12.dp),
            )
        "Button" -> {
            val onClick = { run(node.events["onClick"], nav) }
            val label: @Composable () -> Unit = { Text(node.string("label")) }
            when (node.string("variant", "filled")) {
                "outlined" -> OutlinedButton(onClick = onClick) { label() }
                "text" -> TextButton(onClick = onClick) { label() }
                else -> Button(onClick = onClick) { label() }
            }
        }
        "TextField" -> {
            var v by remember(node.id) { mutableStateOf(node.string("value")) }
            OutlinedTextField(value = v, onValueChange = { v = it }, placeholder = { Text(node.string("placeholder")) })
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
