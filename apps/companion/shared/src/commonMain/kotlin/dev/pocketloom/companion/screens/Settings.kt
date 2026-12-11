package dev.pocketloom.companion

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal const val COMPANION_VERSION: String = "0.1.0"

@Composable
internal fun SettingsScreen(state: CompanionState) {
    val c = Pl.c
    val t = Pl.t
    val s = state.settings
    ScreenScroll {
        ScreenTitle("Settings", Modifier.padding(top = 14.dp, bottom = 16.dp))
        HairLine()
        // SAMPLE: there is no account in the companion yet (see TODO(auth)), so the profile is the design's mock person.
        Row(
            Modifier.fillMaxWidth().padding(vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Box(Modifier.size(48.dp).border(1.dp, c.ac, CircleShape), contentAlignment = Alignment.Center) {
                PlText(
                    state.review.me
                        .split(' ')
                        .map { it.first() }
                        .joinToString(""),
                    t.buttonSmall.copy(fontSize = 18.sp),
                    color = c.act,
                )
            }
            Column(Modifier.weight(1f)) {
                PlText(state.review.me, t.card20.copy(fontSize = 19.sp))
                PlText("sam@fitly.app · Fitly Studio, Pro", t.body(12.5f), color = c.mut)
            }
        }
        HairLine()
        Kicker("Appearance", Modifier.padding(top = 24.dp, bottom = 10.dp))
        Segmented(Appearance.entries.map { it to it.label }, s.appearance, { s.appearance = it })
        Toggle.entries.groupBy { it.group }.forEach { (group, items) ->
            Kicker(group, Modifier.padding(top = 24.dp, bottom = 2.dp))
            items.forEach { SwitchRow(it.label, s.isOn(it), { s.flip(it) }) }
        }
        Kicker("Paired editors", Modifier.padding(top = 24.dp, bottom = 2.dp))
        val live = state.live
        if (live != null) {
            Row(
                Modifier.fillMaxWidth().padding(vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Column(Modifier.weight(1f)) {
                    PlText(hostOf(live.server), t.body())
                    PlText("Active session · ${live.doc.name}", t.body(12f), color = c.mut)
                }
                PlSmallButton("Disconnect", {
                    state.disconnect()
                    state.router.go(Route.Settings)
                    state.showToast("Disconnected from ${hostOf(live.server)}")
                }, color = c.err)
            }
        } else {
            PlText(
                "No editor is paired. Use the Preview tab to connect.",
                t.italic(13.5f),
                Modifier.padding(vertical = 14.dp),
                color = c.mut,
            )
        }
        HairLine()
        PlButton("Sign out", { state.signOut() }, Modifier.padding(top = 22.dp), kind = ButtonKind.Neutral, height = 46.dp, small = true)
        PlText(
            "Companion $COMPANION_VERSION · renders PPM schema 1.0",
            t.body(11.5f),
            Modifier.fillMaxWidth().padding(top = 14.dp),
            color = c.mut,
            align = TextAlign.Center,
        )
    }
}
