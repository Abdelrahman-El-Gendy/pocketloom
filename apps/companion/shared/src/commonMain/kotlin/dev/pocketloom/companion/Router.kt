package dev.pocketloom.companion

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

internal enum class Route { SignIn, Projects, Project, Scan, Connecting, Preview, Console, Permissions, Review, Export, Settings }

internal enum class Tab(
    val label: String,
) {
    Projects("Projects"),
    Preview("Preview"),
    Review("Review"),
    Settings("Settings"),
}

/** The state-based navigation of the companion: one current route, plus the developer menu sheet over the live preview. */
internal class Router(
    start: Route = Route.SignIn,
) {
    var route by mutableStateOf(start)
        private set
    var devMenuOpen by mutableStateOf(false)
        private set

    fun go(next: Route) {
        route = next
        devMenuOpen = false
    }

    fun openDevMenu() {
        if (route == Route.Preview) devMenuOpen = true
    }

    fun closeDevMenu() {
        devMenuOpen = false
    }

    /** Tab bar taps. The Preview tab returns to the running preview when there is one. */
    fun selectTab(
        tab: Tab,
        live: Boolean,
    ) = go(
        when (tab) {
            Tab.Projects -> Route.Projects
            Tab.Preview -> if (live) Route.Preview else Route.Scan
            Tab.Review -> Route.Review
            Tab.Settings -> Route.Settings
        },
    )

    /** System back. Returns false when there is nowhere to go (the host may then leave the app). */
    fun back(): Boolean {
        if (devMenuOpen) {
            devMenuOpen = false
            return true
        }
        val parent = parentOf(route) ?: return false
        go(parent)
        return true
    }

    companion object {
        /** The screen the back button of [route] returns to; null for roots. */
        fun parentOf(route: Route): Route? =
            when (route) {
                Route.Project, Route.Scan, Route.Review, Route.Settings -> Route.Projects
                Route.Export -> Route.Project
                Route.Connecting -> Route.Scan
                Route.Console, Route.Permissions -> Route.Preview
                Route.Projects, Route.SignIn, Route.Preview -> null
            }

        /** The tab bar shows on these screens only (not on sign in, connecting, live preview, console or permissions). */
        fun showsTabs(route: Route): Boolean =
            when (route) {
                Route.Projects, Route.Project, Route.Scan, Route.Review, Route.Export, Route.Settings -> true
                else -> false
            }

        fun tabOf(route: Route): Tab? =
            when (route) {
                Route.Projects, Route.Project, Route.Export -> Tab.Projects
                Route.Scan -> Tab.Preview
                Route.Review -> Tab.Review
                Route.Settings -> Tab.Settings
                else -> null
            }
    }
}
