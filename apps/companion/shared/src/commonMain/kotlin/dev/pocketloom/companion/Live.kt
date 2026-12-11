package dev.pocketloom.companion

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp

internal const val TAG_TABBAR = "tab-bar"
internal const val TAG_PERMISSION = "permission-dialog"

/** A connected preview: header, the current screen, a tab bar when the design has one, and a simulated permission dialog. */
@Composable
internal fun LivePreview(
    doc: PpmDoc,
    rev: Int,
    onDisconnect: () -> Unit,
) {
    val rt = remember { AppRuntime(doc) }
    remember(doc) { rt.update(doc) }
    val screen = doc.screen(rt.current.screenId)
    val showTabs = doc.tabs.size >= 2 && doc.tabs.any { it.screenId == rt.current.screenId }
    Column(Modifier.fillMaxSize().safeDrawingPadding()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("${doc.name} · rev $rev", style = MaterialTheme.typography.labelMedium)
            Row {
                if (rt.canGoBack) TextButton(onClick = { rt.back() }) { Text("Back") }
                TextButton(onClick = onDisconnect) { Text("Disconnect") }
            }
        }
        Column(
            Modifier
                .weight(1f)
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
        ) {
            if (screen != null) PpmNodeView(screen.root, rt) else Text("This project has no screens yet.")
        }
        if (showTabs) {
            NavigationBar(Modifier.testTag(TAG_TABBAR)) {
                doc.tabs.forEach { tab ->
                    NavigationBarItem(
                        selected = tab.screenId == rt.current.screenId,
                        onClick = { rt.selectTab(tab.screenId) },
                        icon = { Text("•") },
                        label = { Text(tab.label) },
                    )
                }
            }
        }
    }
    rt.prompt?.let { p ->
        // Preview only: the generated app asks the operating system; here the answer is just remembered.
        AlertDialog(
            modifier = Modifier.testTag(TAG_PERMISSION),
            onDismissRequest = { rt.answer(false) },
            title = { Text("Allow “${doc.name}” to use ${p.capability}?") },
            text = { Text(p.reason.ifEmpty { "This feature needs your permission." }) },
            confirmButton = { TextButton(onClick = { rt.answer(true) }) { Text("Allow") } },
            dismissButton = { TextButton(onClick = { rt.answer(false) }) { Text("Don’t allow") } },
        )
    }
}
