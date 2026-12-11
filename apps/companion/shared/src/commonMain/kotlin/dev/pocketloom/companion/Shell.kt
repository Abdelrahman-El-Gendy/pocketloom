package dev.pocketloom.companion

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsBottomHeight
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

internal const val TAG_TOAST: String = "toast"

/** The state-based router's host: chrome, safe areas, the current screen and the overlays. */
@Composable
internal fun Shell(state: CompanionState) {
    val c = Pl.c
    val router = state.router
    val route = router.route
    val live = state.live
    val showTabs = Router.showsTabs(route)

    SystemBackHandler(
        enabled = router.devMenuOpen || route != Route.Projects && route != Route.SignIn || live?.runtime?.canGoBack == true,
    ) {
        if (route == Route.Preview && !router.devMenuOpen && live?.runtime?.canGoBack == true) {
            live.runtime.back()
        } else if (!router.back()) {
            live?.runtime?.back()
        }
    }
    LaunchedEffect(state.toast) {
        if (state.toast != null) {
            delay(2600)
            state.toast = null
        }
    }
    val notice = live?.runtime?.notice
    LaunchedEffect(notice) {
        if (notice != null) {
            state.showToast(notice)
            live.runtime.notice = null
        }
    }

    Box(Modifier.fillMaxSize().background(c.bg)) {
        // Real safe areas: top and sides here, the bottom inset is absorbed by the tab bar or a spacer below the content.
        Column(
            Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal)),
        ) {
            Box(Modifier.weight(1f).fillMaxWidth()) {
                when (route) {
                    Route.SignIn -> SignInScreen(state)
                    Route.Projects -> ProjectsScreen(state)
                    Route.Project -> ProjectScreen(state)
                    Route.Scan -> ScanScreen(state)
                    Route.Connecting -> ConnectingScreen(state)
                    Route.Preview -> if (live != null) LivePreview(live, state) else ScanScreen(state)
                    Route.Console -> ConsoleScreen(state)
                    Route.Permissions -> if (live != null) PermissionsScreen(live, state) else ScanScreen(state)
                    Route.Review -> ReviewScreen(state)
                    Route.Export -> ExportScreen(state)
                    Route.Settings -> SettingsScreen(state)
                }
            }
            if (showTabs) {
                TabBar(Router.tabOf(route)) { router.selectTab(it, live != null) }
            } else {
                Spacer(Modifier.windowInsetsBottomHeight(WindowInsets.safeDrawing))
            }
        }
        if (router.devMenuOpen && live != null && route == Route.Preview) DevMenuSheet(live, state)
        if (live != null && route == Route.Preview) live.runtime.prompt?.let { PermissionPromptDialog(live, it) }
        state.toast?.let { msg ->
            Box(
                Modifier
                    .align(Alignment.BottomCenter)
                    .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal))
                    .padding(start = 16.dp, end = 16.dp, bottom = if (showTabs) (if (isIos) 64.dp else 80.dp) else 24.dp)
                    .fillMaxWidth()
                    .border(1.dp, c.dv, RoundedCornerShape(4.dp))
                    .background(c.osf, RoundedCornerShape(4.dp))
                    .padding(horizontal = 16.dp, vertical = 12.dp),
            ) { PlText(msg, Pl.t.body(13.5f)) }
        }
    }
}

private val TABS =
    listOf(
        Tab.Projects to PlIcon.Folder,
        Tab.Preview to PlIcon.ScanLine,
        Tab.Review to PlIcon.MessageSquare,
        Tab.Settings to PlIcon.SlidersHorizontal,
    )

/** Flat on iOS (labels 10.5), a pill indicator on a surface bar on Android. The bottom inset is part of the bar. */
@Composable
private fun TabBar(
    selected: Tab?,
    onSelect: (Tab) -> Unit,
) {
    val c = Pl.c
    val t = Pl.t
    Column(
        Modifier
            .fillMaxWidth()
            .background(if (isIos) c.bg else c.sf)
            .border(1.dp, c.dv, androidx.compose.ui.graphics.RectangleShape)
            .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal)),
    ) {
        Row(Modifier.fillMaxWidth().padding(top = if (isIos) 0.dp else 10.dp, bottom = if (isIos) 0.dp else 12.dp)) {
            TABS.forEach { (tab, icon) ->
                val on = tab == selected
                val color = if (on) c.act else c.mut
                Column(
                    Modifier
                        .weight(
                            1f,
                        ).then(if (isIos) Modifier.height(52.dp) else Modifier)
                        .plClick(role = androidx.compose.ui.semantics.Role.Tab) {
                            onSelect(tab)
                        },
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(if (isIos) 2.dp else 4.dp, Alignment.CenterVertically),
                ) {
                    if (isIos) {
                        PlIconView(icon, color, size = 23.dp)
                        PlText(tab.label, t.body(10.5f), color = color)
                    } else {
                        Box(
                            Modifier.size(58.dp, 30.dp).border(1.dp, if (on) c.ac else Color.Transparent, RoundedCornerShape(15.dp)),
                            contentAlignment = Alignment.Center,
                        ) { PlIconView(icon, color, size = 21.dp) }
                        PlText(tab.label, t.body(12f), color = color)
                    }
                }
            }
        }
    }
}
