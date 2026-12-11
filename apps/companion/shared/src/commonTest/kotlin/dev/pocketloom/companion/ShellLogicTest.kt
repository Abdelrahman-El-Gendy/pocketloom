package dev.pocketloom.companion

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ValidationTest {
    @Test fun acceptsOrdinaryAddresses() {
        assertTrue(isValidEmail("p1@example.com"))
        assertTrue(isValidEmail("  sam@fitly.app "))
        assertNull(emailError("a.b+c@studio.co.uk"))
    }

    @Test fun rejectsIncompleteAddressesWithTheDesignCopy() {
        assertEquals("Enter your work email to get a sign-in link.", emailError(""))
        assertEquals("Enter your work email to get a sign-in link.", emailError("   "))
        assertEquals("That email looks incomplete. Check for typos.", emailError("sam@"))
        assertEquals("That email looks incomplete. Check for typos.", emailError("sam@fitly"))
        assertEquals("That email looks incomplete. Check for typos.", emailError("sam fitly@x.io"))
        assertFalse(isValidEmail("@x.io"))
    }
}

class AppearanceTest {
    @Test fun systemFollowsTheOsOthersOverrideIt() {
        assertTrue(resolveDark(Appearance.System, true))
        assertFalse(resolveDark(Appearance.System, false))
        assertFalse(resolveDark(Appearance.Light, true))
        assertTrue(resolveDark(Appearance.Dark, false))
    }

    @Test fun togglesStartWithTheDesignDefaultsAndFlip() {
        val s = SettingsState()
        assertTrue(s.isOn(Toggle.Shake))
        assertFalse(s.isOn(Toggle.Haptics))
        s.flip(Toggle.Haptics)
        s.flip(Toggle.Shake)
        assertTrue(s.isOn(Toggle.Haptics))
        assertFalse(s.isOn(Toggle.Shake))
        assertEquals(Appearance.System, s.appearance)
    }
}

class ConnectingStepsTest {
    private val rt get() = AppRuntime(PpmDoc("T", "h", emptyList(), emptyMap()))
    private val doc = PpmDoc("T", "h", emptyList(), emptyMap())

    @Test fun stepFollowsTheRealSessionStates() {
        assertEquals(0, connectionStep(Session.Connecting("http://h", "ABC123")))
        assertEquals(1, connectionStep(Session.Connecting("http://h", "ABC123", opened = true)))
        assertEquals(2, connectionStep(Session.Live("http://h", "ABC123", rt, doc, 1)))
        assertEquals(CONNECT_STEPS, connectionStep(Session.Live("http://h", "ABC123", rt, doc, 1, ready = true)))
        assertEquals(0, connectionStep(Session.Idle))
    }

    @Test fun stepStatesAreDoneActivePending() {
        assertEquals(listOf(StepState.Active, StepState.Pending, StepState.Pending), (0..2).map { stepState(it, 0) })
        assertEquals(listOf(StepState.Done, StepState.Active, StepState.Pending), (0..2).map { stepState(it, 1) })
        assertEquals(listOf(StepState.Done, StepState.Done, StepState.Done), (0..2).map { stepState(it, 3) })
    }

    @Test fun detailsUseTheRealDocumentOnceItIsKnown() {
        val leaf = PpmNode("b", "Button", "b", emptyMap(), emptyMap(), emptyList())
        val root = PpmNode("r", "Column", "r", emptyMap(), emptyMap(), listOf(leaf, leaf))
        val d = PpmDoc("T", "s", listOf(PpmScreen("s", "S", "/s", root)), emptyMap())
        assertEquals("1 screens · 3 nodes", connectSteps(2, "host:1", d, "x")[1].detail)
        assertEquals("Waiting for the editor", connectSteps(0, "host:1", null, "x")[1].detail)
        assertEquals("host:1 · Pocketloom editor", connectSteps(0, "host:1", null, "x")[0].detail)
    }
}

class RouterTest {
    @Test fun tabsShowOnlyWhereTheDesignHasThem() {
        val shown = Route.entries.filter { Router.showsTabs(it) }.toSet()
        assertEquals(setOf(Route.Projects, Route.Project, Route.Scan, Route.Review, Route.Export, Route.Settings), shown)
    }

    @Test fun backFollowsTheDesign() {
        val r = Router(Route.Export)
        assertTrue(r.back())
        assertEquals(Route.Project, r.route)
        assertTrue(r.back())
        assertEquals(Route.Projects, r.route)
        assertFalse(r.back()) // root: the host may leave the app
        r.go(Route.Connecting)
        r.back()
        assertEquals(Route.Scan, r.route)
        r.go(Route.Console)
        r.back()
        assertEquals(Route.Preview, r.route)
    }

    @Test fun previewTabReturnsToTheLivePreviewOtherwiseScans() {
        val r = Router(Route.Projects)
        r.selectTab(Tab.Preview, live = false)
        assertEquals(Route.Scan, r.route)
        r.selectTab(Tab.Preview, live = true)
        assertEquals(Route.Preview, r.route)
        r.selectTab(Tab.Review, live = true)
        assertEquals(Route.Review, r.route)
        r.selectTab(Tab.Settings, live = false)
        assertEquals(Route.Settings, r.route)
        assertEquals(Tab.Settings, Router.tabOf(r.route))
    }

    @Test fun devMenuOpensOnlyOverThePreviewAndBackClosesItFirst() {
        val r = Router(Route.Scan)
        r.openDevMenu()
        assertFalse(r.devMenuOpen)
        r.go(Route.Preview)
        r.openDevMenu()
        assertTrue(r.devMenuOpen)
        assertTrue(r.back())
        assertFalse(r.devMenuOpen)
        assertEquals(Route.Preview, r.route)
        r.openDevMenu()
        r.go(Route.Console)
        assertFalse(r.devMenuOpen)
    }
}

class SessionFlowTest {
    private fun doc(name: String = "Fitly") =
        PpmDoc(name, "s", listOf(PpmScreen("s", "S", "/s", PpmNode("r", "Column", "r", emptyMap(), emptyMap(), emptyList()))), emptyMap())

    private fun state(code: String? = null) =
        CompanionState(
            "http://10.0.2.2:8084",
            code,
            SampleProjectsRepository(),
            SampleReviewRepository(),
            SampleExportRepository(),
            ConsoleLog(clock = {
                "t"
            }),
            { 1_000L },
        )

    @Test fun startsOnSignInAndPairingByCodeNeedsNoSignIn() {
        assertEquals(Route.SignIn, state().router.route)
        val s = state("K7P2QX")
        assertEquals(Route.Connecting, s.router.route)
        assertTrue(s.session is Session.Connecting)
    }

    @Test fun eventsWalkTheConnectingSteps() {
        val s = state()
        assertTrue(s.pair("pocketloom://pair?s=http%3A%2F%2F10.0.2.2%3A8084&c=K7P2QX"))
        assertEquals(0, connectionStep(s.session))
        s.onEvent(ConnectionEvent.Opened)
        assertEquals(1, connectionStep(s.session))
        s.onEvent(ConnectionEvent.Message(PreviewMessage.Snapshot(1, doc())))
        assertEquals(2, connectionStep(s.session))
        assertNotNull(s.live)
        s.markReady()
        assertEquals(CONNECT_STEPS, connectionStep(s.session))
        assertEquals("Fitly", s.recents.single().project)
        s.onEvent(ConnectionEvent.Message(PreviewMessage.Patch(2, doc("Fitly 2"))))
        assertEquals(2, s.live?.rev)
        assertEquals(
            "Fitly 2",
            s.live
                ?.runtime
                ?.doc
                ?.name,
        )
        assertTrue(s.log.entries.any { it.message.startsWith("Applied patch") })
    }

    @Test fun badCodeIsRejectedAndClosedSocketFailsTheSession() {
        val s = state()
        assertFalse(s.pair("https://example.com"))
        assertEquals("That code is not from Pocketloom.", s.pairingError)
        s.connect("http://h", "ABCDEF")
        s.onEvent(ConnectionEvent.Closed("Session expired"))
        assertTrue(s.session is Session.Failed)
        assertEquals(Route.Scan, s.router.route)
        assertEquals("Session expired", s.pairingError)
        assertTrue(s.log.entries.any { it.level == LogLevel.Error })
    }

    @Test fun disconnectReturnsToScanAndSignOutToSignIn() {
        val s = state("ABCDEF")
        s.disconnect()
        assertEquals(Session.Idle, s.session)
        assertEquals(Route.Scan, s.router.route)
        s.signIn()
        assertEquals(Route.Projects, s.router.route)
        s.signOut()
        assertEquals(Route.SignIn, s.router.route)
    }

    @Test fun helpersFormatHostsAndAges() {
        assertEquals("10.0.2.2:8084", hostOf("http://10.0.2.2:8084/"))
        assertEquals("just now", ageLabel(20_000))
        assertEquals("5 min ago", ageLabel(5 * 60_000L))
        assertEquals("2 h ago", ageLabel(2 * 3_600_000L))
    }
}

class SampleRepositoriesTest {
    @Test fun reviewFiltersResolveAndReply() {
        val r = SampleReviewRepository()
        assertEquals(4, r.openCount())
        assertEquals(1, r.visible(ThreadFilter.Resolved).size)
        assertEquals(
            listOf(
                "Splash holds for 1.2 s. Shorten to 600 ms?",
                "@Sam does the avatar need a fallback when photo access is denied?",
            ).sorted(),
            r
                .visible(ThreadFilter.Mine)
                .map {
                    it.text
                }.sorted(),
        )
        r.toggleResolved(2)
        assertEquals(3, r.openCount())
        r.reply(1, "  On it ")
        r.reply(1, "   ")
        assertEquals(
            2,
            r.threads
                .first { it.id == 1 }
                .replies.size,
        )
        assertEquals(
            "On it",
            r.threads
                .first { it.id == 1 }
                .replies
                .last()
                .text,
        )
    }

    @Test fun exportRetryMarksTheFailedRecord() {
        val e = SampleExportRepository()
        assertTrue(e.history.first { it.version == "v11" }.failed)
        e.retry("v11")
        val v11 = e.history.first { it.version == "v11" }
        assertFalse(v11.failed)
        assertTrue(v11.retried)
    }
}
