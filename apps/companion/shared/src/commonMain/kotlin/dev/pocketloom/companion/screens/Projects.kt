package dev.pocketloom.companion

import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp

internal const val TAG_PROJECT_ROW: String = "project-row"

@Composable
internal fun ProjectsScreen(state: CompanionState) {
    val c = Pl.c
    val t = Pl.t
    var wsOpen by remember { mutableStateOf(false) }
    val ws = state.workspace
    ScreenScroll {
        Row(Modifier.fillMaxWidth().padding(top = 10.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Row(
                Modifier.weight(1f).heightIn(min = 44.dp).plClick { wsOpen = !wsOpen },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                PlText(ws.name, t.body())
                PlIconView(PlIcon.ChevronDown, c.tx, size = 16.dp, strokeWidth = 1.6f)
            }
            Tag(ws.plan, c.tag, c.tagfg)
        }
        if (wsOpen) {
            Column(Modifier.fillMaxWidth().padding(bottom = 8.dp).border(1.dp, c.dv, RoundedCornerShape(4.dp))) {
                state.projects.workspaces.forEach { w ->
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .plClick {
                                state.workspace = w
                                wsOpen = false
                            }.padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        PlText(w.name, t.body(14f), Modifier.weight(1f))
                        PlText(w.meta, t.body(12f), color = c.mut)
                    }
                    HairLine()
                }
            }
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            ScreenTitle("Projects", Modifier.weight(1f))
            Box(
                Modifier.size(44.dp).border(1.dp, c.dv, RoundedCornerShape(4.dp)).plClick(shape = RoundedCornerShape(4.dp)) {
                    state.showToast("Search is not available yet.")
                },
                contentAlignment = Alignment.Center,
            ) { PlIconView(PlIcon.Search, c.tx, size = 18.dp, strokeWidth = 1.6f) }
        }
        HairLine(Modifier.padding(top = 16.dp, bottom = 4.dp))
        state.projects.projects(ws).forEach { p ->
            Row(
                Modifier
                    .fillMaxWidth()
                    .plClick {
                        state.selectedProject = p
                        state.router.go(Route.Project)
                    }.padding(vertical = 14.dp)
                    .testTag(TAG_PROJECT_ROW),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Box(
                    Modifier.size(42.dp, 76.dp).border(1.dp, c.dv, RoundedCornerShape(8.dp)).hatched(c.dv),
                    contentAlignment = Alignment.Center,
                ) { PlText(p.name.take(1), t.mono(9f), color = c.mut) }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PlText(p.name, t.card20, Modifier.weight(1f), maxLines = 1)
                        when (p.status) {
                            ProjectStatus.Shared -> Tag(p.status.label, androidx.compose.ui.graphics.Color.Transparent, c.act, c.ac)
                            ProjectStatus.Exported -> Tag(p.status.label, c.tag, c.tagfg)
                            ProjectStatus.Draft -> Tag(p.status.label, androidx.compose.ui.graphics.Color.Transparent, c.mut, c.dv)
                        }
                    }
                    PlText(p.meta, t.body(13f), color = c.mut)
                    PlText(p.edited, t.body(12f), color = c.mut)
                }
            }
            HairLine()
        }
        Kicker("Recent exports", Modifier.padding(top = 28.dp, bottom = 6.dp))
        state.projects.recentExports(ws).forEach { r ->
            Row(
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .plClick { state.router.go(Route.Export) }
                    .padding(vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                PlText(r.name, t.body(14f), Modifier.weight(1f))
                PlText(r.meta, t.body(12f), color = c.mut, tabular = true)
            }
            HairLine()
        }
    }
}

@Composable
internal fun ProjectScreen(state: CompanionState) {
    val c = Pl.c
    val t = Pl.t
    val project = state.selectedProject ?: state.projects.projects(state.workspace).first()
    val d = state.projects.detail(project)
    ScreenScroll {
        BackButton("Projects", { state.router.go(Route.Projects) })
        ScreenTitle(d.name, Modifier.padding(top = 4.dp, bottom = 4.dp))
        PlText(d.subtitle, t.body(13f), color = c.mut)
        Column(Modifier.padding(top = 20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            PlButton(
                "Preview on this phone",
                { state.router.selectTab(Tab.Preview, state.live != null) },
                icon = PlIcon.Play,
                small = true,
            )
            PlButton(
                "Scan a code from the editor",
                { state.router.go(Route.Scan) },
                kind = ButtonKind.Neutral,
                height = 46.dp,
                small = true,
            )
        }
        Kicker("Screens · ${d.screens.size}", Modifier.padding(top = 28.dp, bottom = 10.dp))
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            d.screens.forEachIndexed { i, name ->
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Box(Modifier.size(62.dp, 112.dp).border(1.dp, if (i == 0) c.ac else c.dv, RoundedCornerShape(9.dp)).hatched(c.dv))
                    PlText(name, t.body(11.5f), color = c.mut)
                }
            }
        }
        PlText(d.startNote, t.italic(11.5f), Modifier.padding(top = 6.dp), color = c.mut)
        HairLine(Modifier.padding(top = 22.dp))
        ListRow(PlIcon.MessageSquare, "Open comments", state.review.openCount().toString(), { state.router.go(Route.Review) })
        ListRow(PlIcon.Package, d.exportLabel, "Verifying build", { state.router.go(Route.Export) })
        Kicker("Capabilities", Modifier.padding(top = 24.dp, bottom = 10.dp))
        ChipRow(d.capabilities)
    }
}
