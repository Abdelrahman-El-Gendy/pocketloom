package dev.pocketloom.companion

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.unit.dp

internal const val TAG_EXPORT_DONE: String = "export-done"

@Composable
internal fun ExportScreen(state: CompanionState) {
    val c = Pl.c
    val t = Pl.t
    val repo = state.export
    var step by remember { mutableIntStateOf(0) }
    var run by remember { mutableIntStateOf(0) }
    // Sample pipeline: the steps advance on a timer, nothing is generated.
    LaunchedEffect(run) { repo.run().collect { step = it } }
    val done = step >= repo.steps.size
    ScreenScroll {
        BackButton(state.selectedProject?.name ?: "Fitly", { state.router.go(Route.Project) })
        ScreenTitle(repo.title, Modifier.padding(top = 2.dp, bottom = 4.dp), t.h1Compact)
        PlText(repo.subtitle, t.body(13f), Modifier.padding(bottom = 16.dp), color = c.mut)
        Column(Modifier.fillMaxWidth().border(1.dp, c.dv, RoundedCornerShape(4.dp)).padding(horizontal = 16.dp, vertical = 4.dp)) {
            repo.steps.forEachIndexed { i, s ->
                val st = stepState(i, step)
                Row(
                    Modifier.fillMaxWidth().padding(vertical = 12.dp).alpha(if (st == StepState.Pending) 0.5f else 1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    StepMarker(st, 22.dp)
                    PlText(s.label, t.body(14.5f), Modifier.weight(1f))
                    PlText(s.detail, t.body(12f), color = c.mut)
                }
                HairLine()
            }
            if (done) {
                Column(Modifier.fillMaxWidth().padding(top = 14.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        PlText(repo.artifact.first, t.body(14f))
                        PlText(repo.artifact.second, t.body(14f), color = c.mut, tabular = true)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PlButton("Share link", {
                            state.showToast("Download link copied. It expires in 15 minutes.")
                        }, Modifier.weight(1f), height = 44.dp, small = true)
                        PlButton(
                            "Permissions report",
                            { state.showToast("Permissions report opened") },
                            Modifier.weight(1f),
                            kind = ButtonKind.Neutral,
                            height = 44.dp,
                            small = true,
                        )
                    }
                }
            }
        }
        Kicker("${repo.warnings.size} warnings · export allowed", Modifier.padding(top = 24.dp, bottom = 4.dp))
        repo.warnings.forEach { w ->
            Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                PlText("WARN", t.mono(11f, androidx.compose.ui.text.font.FontWeight.Medium), Modifier.padding(top = 2.dp), color = c.act)
                PlText(w, t.body(13.5f))
            }
            HairLine()
        }
        Kicker("History", Modifier.padding(top = 24.dp, bottom = 4.dp))
        repo.history.forEach { h ->
            Row(
                Modifier.fillMaxWidth().padding(vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row {
                        PlText(h.version, t.body())
                        PlText(" · ${h.date}", t.body(12f), Modifier.padding(top = 3.dp), color = c.mut)
                    }
                    PlText(h.status, t.body(12.5f), color = if (h.failed) c.err else c.mut)
                }
                if (h.failed) {
                    PlSmallButton("Retry", {
                        repo.retry(h.version)
                        run++
                        state.showToast("Retrying as v13")
                    })
                } else if (!h.retried) {
                    PlSmallButton("Download", { state.showToast("fitly-${h.version}.zip link copied") })
                } else {
                    PlSmallButton("Download", { state.showToast("fitly-${h.version}.zip link copied") })
                }
            }
            HairLine()
        }
    }
}
