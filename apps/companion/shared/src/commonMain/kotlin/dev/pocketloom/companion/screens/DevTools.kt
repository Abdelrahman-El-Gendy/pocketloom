package dev.pocketloom.companion

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal const val TAG_DEV_MENU: String = "dev-menu"
internal const val TAG_CONSOLE_ROW: String = "console-row"

private class DevItem(
    val label: String,
    val meta: String,
    val icon: PlIcon,
    val danger: Boolean = false,
    val onClick: () -> Unit,
)

/** Bottom sheet over the live preview. */
@Composable
internal fun DevMenuSheet(
    live: Session.Live,
    state: CompanionState,
) {
    val c = Pl.c
    val t = Pl.t
    val router = state.router
    val items =
        listOf(
            DevItem("Reload", "", PlIcon.RefreshCw) {
                state.reload()
                state.showToast("Reloading from the editor")
            },
            DevItem("Reset state", "", PlIcon.RotateCcw) {
                live.runtime.reset()
                router.closeDevMenu()
                state.showToast("State reset. Navigation and variables cleared.")
            },
            DevItem("Show layout bounds", if (state.showBounds) "On" else "Off", PlIcon.SquareDashed) {
                state.showBounds = !state.showBounds
                router.closeDevMenu()
            },
            DevItem("Console logs", state.log.size.toString(), PlIcon.Terminal) { router.go(Route.Console) },
            DevItem("Permissions", "", PlIcon.Shield) { router.go(Route.Permissions) },
            DevItem("Disconnect", "", PlIcon.LogOut, danger = true) {
                state.disconnect()
                state.showToast("Disconnected from the session")
            },
        )
    Box(Modifier.fillMaxSize()) {
        Box(Modifier.fillMaxSize().background(c.scrim).plClick(pressed = Color.Transparent, role = null) { router.closeDevMenu() })
        Column(
            Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .testTag(TAG_DEV_MENU)
                .background(c.bg, RoundedCornerShape(topStart = 14.dp, topEnd = 14.dp))
                .border(1.dp, c.dv, RoundedCornerShape(topStart = 14.dp, topEnd = 14.dp))
                .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal))
                .padding(start = 20.dp, end = 20.dp, top = 10.dp, bottom = 12.dp),
        ) {
            Box(Modifier.align(Alignment.CenterHorizontally).size(36.dp, 4.dp).background(c.dv, RoundedCornerShape(2.dp)))
            PlText("Developer menu", t.title24, Modifier.padding(top = 14.dp))
            PlText(
                "${live.doc.name} · connected to ${hostOf(live.server)}",
                t.body(12.5f),
                Modifier.padding(top = 4.dp, bottom = 10.dp),
                color = c.mut,
            )
            items.forEach { d ->
                HairLine()
                Row(
                    Modifier.fillMaxWidth().height(52.dp).plClick(onClick = d.onClick),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Box(Modifier.width(22.dp), contentAlignment = Alignment.Center) {
                        PlIconView(d.icon, if (d.danger) c.err else c.act, size = 19.dp)
                    }
                    PlText(d.label, t.body(), Modifier.weight(1f), color = if (d.danger) c.err else c.tx)
                    if (d.meta.isNotEmpty()) PlText(d.meta, t.body(12.5f), color = c.mut, tabular = true)
                }
            }
        }
    }
}

@Composable
internal fun ConsoleScreen(state: CompanionState) {
    val c = Pl.c
    val t = Pl.t
    var filter by remember { mutableStateOf(LogFilter.All) }
    val shown = state.log.shown(filter)
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(horizontal = 20.dp)) {
            BackButton("Preview", { state.router.go(Route.Preview) })
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
                ScreenTitle("Console", Modifier.weight(1f).padding(top = 2.dp), t.h1Compact)
                PlSmallButton("Clear", { state.log.clear() })
            }
            Row(
                Modifier.padding(top = 8.dp, bottom = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                PulseDot()
                // The relay has no log channel yet, so entries stay on this phone.
                PlText("Captured on this phone. The editor's Console panel does not receive them yet.", t.body(12f), color = c.mut)
            }
            Segmented(LogFilter.entries.map { it to it.label }, filter, { filter = it }, height = 38.dp)
        }
        LazyColumn(
            Modifier.weight(1f).fillMaxWidth().padding(horizontal = 20.dp),
            contentPadding =
                androidx.compose.foundation.layout
                    .PaddingValues(top = 10.dp, bottom = 20.dp),
        ) {
            items(shown, key = { it.id }) { l ->
                Row(
                    Modifier.fillMaxWidth().padding(vertical = 9.dp).testTag(TAG_CONSOLE_ROW),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    PlText(l.time, t.mono(), color = c.mut)
                    PlText(
                        l.level.short,
                        t.mono(weight = FontWeight.Medium),
                        Modifier.width(44.dp),
                        color =
                            when (l.level) {
                                LogLevel.Info -> c.mut
                                LogLevel.Warn -> c.act
                                LogLevel.Error -> c.err
                            },
                    )
                    Column(Modifier.weight(1f)) {
                        PlText(l.message, t.mono())
                        PlText(l.source, t.mono(), color = c.mut)
                    }
                }
                HairLine()
            }
            if (shown.isEmpty()) {
                item {
                    PlText(
                        "No entries for this filter yet.",
                        t.italic(14f),
                        Modifier.fillMaxWidth().padding(vertical = 40.dp),
                        color = c.mut,
                        align = TextAlign.Center,
                    )
                }
            }
        }
    }
}

@Composable
internal fun PermissionsScreen(
    live: Session.Live,
    state: CompanionState,
) {
    val c = Pl.c
    val t = Pl.t
    val rt = live.runtime
    ScreenScroll {
        BackButton("Preview", { state.router.go(Route.Preview) })
        ScreenTitle("Permissions", Modifier.padding(top = 2.dp, bottom = 6.dp), t.h1Compact)
        PlText(
            "Set each state to test how ${live.doc.name} behaves. Changes apply to this preview only.",
            t.body(14f),
            Modifier.padding(bottom = 6.dp),
            color = c.mut,
        )
        if (live.doc.capabilities.isEmpty()) {
            PlText(
                "This project has no capabilities turned on.",
                t.italic(14f),
                Modifier.fillMaxWidth().padding(vertical = 40.dp),
                color = c.mut,
                align = TextAlign.Center,
            )
        }
        live.doc.capabilities.forEach { (id, reason) ->
            val info = capabilityInfo(id)
            val current = rt.permissionState(id)
            Column(Modifier.fillMaxWidth().padding(top = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    PlText(info.name, t.card20, Modifier.weight(1f))
                    PlText(info.key, t.mono(10.5f), color = c.mut)
                }
                if (reason.isNotBlank()) PlText("“$reason”", t.italic(13f), color = c.mut)
                Segmented(PermState.entries.map { it to it.label }, current, { rt.overridePermission(id, it) })
                if (current == PermState.Denied) {
                    PlText("${live.doc.name} will show its rationale screen, then link to Settings.", t.body(12.5f), color = c.mut)
                }
                Box(Modifier.padding(top = 8.dp)) { HairLine() }
            }
        }
        PlButton(
            "Reset all to Not asked",
            {
                rt.resetPermissions()
                state.showToast("All permissions reset to Not asked")
            },
            Modifier.padding(top = 18.dp),
            kind = ButtonKind.Neutral,
            height = 46.dp,
            small = true,
        )
    }
}

/** OS-style permission dialog (08): iOS alert or Android bottom-less dialog, chosen by platform. */
@Composable
internal fun PermissionPromptDialog(
    live: Session.Live,
    prompt: PermissionPrompt,
) {
    val c = Pl.c
    val info = capabilityInfo(prompt.capability)
    val rt = live.runtime
    val reason = prompt.reason.ifEmpty { "This feature needs your permission." }
    val system = FontFamily.Default
    val shape = RoundedCornerShape(if (isIos) 14.dp else 26.dp)
    Box(
        Modifier
            .fillMaxSize()
            .background(if (isIos) PlOverlay.iosPromptScrim else PlOverlay.androidPromptScrim)
            .plClick(pressed = Color.Transparent, role = null) {},
        contentAlignment = Alignment.Center,
    ) {
        Column(
            Modifier
                .width(if (isIos) 270.dp else 316.dp)
                .testTag(TAG_PERMISSION)
                .shadow(24.dp, shape, ambientColor = PlOverlay.shadow, spotColor = PlOverlay.shadow)
                .clip(shape)
                .background(c.osf),
        ) {
            if (isIos) {
                Column(
                    Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 18.dp, bottom = 16.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    PlText(
                        info.iosTitle(live.doc.name),
                        t16(system),
                        align = TextAlign.Center,
                    )
                    PlText("$reason.", t13(system), Modifier.padding(top = 4.dp), align = TextAlign.Center)
                }
                HairLine()
                Row(Modifier.fillMaxWidth().height(44.dp)) {
                    PromptButton("Don't Allow", false, Modifier.weight(1f), system) { rt.answer(false) }
                    Box(Modifier.width(1.dp).fillMaxSize().background(c.dv))
                    PromptButton("Allow", true, Modifier.weight(1f), system) { rt.answer(true) }
                }
            } else {
                Column(
                    Modifier.fillMaxWidth().padding(start = 22.dp, end = 22.dp, top = 22.dp, bottom = 14.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    PlText(
                        info.androidTitle(live.doc.name),
                        androidx.compose.ui.text
                            .TextStyle(fontFamily = system, fontSize = 17.sp, lineHeight = 23.sp),
                        align = TextAlign.Center,
                    )
                    PlText(
                        reason,
                        androidx.compose.ui.text
                            .TextStyle(fontFamily = system, fontSize = 13.sp, lineHeight = 18.sp),
                        Modifier.padding(top = 8.dp),
                        color = c.mut,
                        align = TextAlign.Center,
                    )
                    Column(Modifier.padding(top = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("While using the app" to true, "Only this time" to true, "Don't allow" to false).forEach { (label, allow) ->
                            Box(
                                Modifier
                                    .fillMaxWidth()
                                    .height(46.dp)
                                    .border(1.dp, c.dv, RoundedCornerShape(23.dp))
                                    .plClick(shape = RoundedCornerShape(23.dp)) { rt.answer(allow) },
                                contentAlignment = Alignment.Center,
                            ) {
                                PlText(
                                    label,
                                    androidx.compose.ui.text.TextStyle(
                                        fontFamily = system,
                                        fontWeight = FontWeight.Medium,
                                        fontSize = 14.sp,
                                    ),
                                    color = c.act,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun t16(f: FontFamily) =
    androidx.compose.ui.text
        .TextStyle(fontFamily = f, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, lineHeight = 21.sp)

private fun t13(f: FontFamily) =
    androidx.compose.ui.text
        .TextStyle(fontFamily = f, fontSize = 13.sp, lineHeight = 17.5.sp)

@Composable
private fun PromptButton(
    label: String,
    bold: Boolean,
    modifier: Modifier,
    family: FontFamily,
    onClick: () -> Unit,
) {
    Box(modifier.fillMaxSize().plClick(onClick = onClick), contentAlignment = Alignment.Center) {
        PlText(
            label,
            androidx.compose.ui.text.TextStyle(
                fontFamily = family,
                fontSize = 16.sp,
                fontWeight = if (bold) FontWeight.SemiBold else FontWeight.Normal,
            ),
            color = Pl.c.act,
        )
    }
}
