package dev.pocketloom.companion

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class RuntimeTest {
    private fun node(
        id: String,
        events: Map<String, List<PpmAction>> = emptyMap(),
    ) = PpmNode(id, "Button", id, emptyMap(), events, emptyList())

    private fun screen(
        id: String,
        route: String = "/$id",
    ) = PpmScreen(id, id, route, node("root_$id"))

    private fun doc(
        tabs: List<PpmTab> = emptyList(),
        caps: Map<String, String> = emptyMap(),
        state: List<PpmVar> = listOf(PpmVar("count", "number", 0.0), PpmVar("name", "string", "Ana")),
    ) = PpmDoc(
        name = "T",
        startScreenId = "home",
        screens = listOf(screen("home"), screen("detail", "/detail/:id"), screen("stats")),
        tokens = emptyMap(),
        state = state,
        tabs = tabs,
        capabilities = caps,
    )

    @Test fun fetchAnswersFromSampleRowsAndExposesDataVariables() {
        val users = PpmCollection("users", listOf(mapOf("name" to "Ada"), mapOf("name" to "Bo")))
        val d = doc().copy(dataSources = listOf(users))
        val rt = AppRuntime(d)
        assertEquals(2.0, Expr.evaluate("\$data.users.count", rt.env()))
        assertEquals(false, Expr.evaluate("\$data.users.loading", rt.env()))
        assertEquals(false, Expr.evaluate("\$data.users.error", rt.env()))
        rt.run(
            listOf(
                PpmAction.Fetch(
                    "users",
                    onSuccess = listOf(PpmAction.SetState("count", "\$data.users.count")),
                    onError = listOf(PpmAction.SetState("count", "99")),
                ),
            ),
        )
        assertEquals(2.0, rt.vars["count"])
        // A fetch of a source that does not exist does nothing, not even its follow-ups.
        rt.run(listOf(PpmAction.Fetch("nope", listOf(PpmAction.SetState("count", "7")), emptyList())))
        assertEquals(2.0, rt.vars["count"])
    }

    @Test fun startsOnTheStartScreenWithInitialState() {
        val rt = AppRuntime(doc())
        assertEquals("home", rt.current.screenId)
        assertEquals(0.0, rt.vars["count"])
        assertEquals("Ana", rt.vars["name"])
    }

    @Test fun setStateEvaluatesAndChecksTypes() {
        val rt = AppRuntime(doc())
        rt.run(
            listOf(
                PpmAction.SetState("count", "\$state.count + 1"),
                PpmAction.SetState("count", "\$state.count * 10"),
                PpmAction.SetState("name", "\$state.count"), // number into a string variable: ignored
                PpmAction.SetState("nope", "1"), // unknown variable: ignored
            ),
        )
        assertEquals(10.0, rt.vars["count"])
        assertEquals("Ana", rt.vars["name"])
    }

    @Test fun navigatePassesEvaluatedArgsAndBackPops() {
        val rt = AppRuntime(doc())
        rt.run(
            listOf(PpmAction.SetState("count", "\$state.count + 2"), PpmAction.Navigate("detail", mapOf("id" to "`#\${\$state.count}`"))),
        )
        assertEquals("detail", rt.current.screenId)
        assertEquals(mapOf("id" to "#2"), rt.current.args)
        assertEquals("#2", Expr.evaluate("\$route.id", rt.env()))
        rt.back()
        assertEquals("home", rt.current.screenId)
        rt.back() // nothing below the first screen
        assertEquals("home", rt.current.screenId)
    }

    @Test fun navigatingToAMissingScreenIsIgnored() {
        val rt = AppRuntime(doc())
        rt.run(listOf(PpmAction.Navigate("ghost")))
        assertEquals("home", rt.current.screenId)
    }

    @Test fun tabSelectionRestartsTheStack() {
        val rt = AppRuntime(doc())
        rt.run(listOf(PpmAction.Navigate("detail")))
        rt.selectTab("stats")
        assertEquals(1, rt.stack.size)
        assertEquals("stats", rt.current.screenId)
    }

    @Test fun permissionDialogBlocksInputUntilAnsweredAndIsAskedOnce() {
        val rt = AppRuntime(doc(caps = mapOf("camera" to "Scan meals")))
        rt.run(listOf(PpmAction.RequestPermission("camera"), PpmAction.SetState("count", "5")))
        assertEquals("camera", rt.prompt?.capability)
        assertEquals("Scan meals", rt.prompt?.reason)
        assertEquals(0.0, rt.vars["count"]) // the rest waits
        rt.run(listOf(PpmAction.Navigate("stats")))
        assertEquals("home", rt.current.screenId) // blocked
        rt.answer(false)
        assertNull(rt.prompt)
        rt.run(listOf(PpmAction.RequestPermission("camera")))
        assertNull(rt.prompt) // remembered, not asked again
    }

    @Test fun capabilityThatIsOffNeverPrompts() {
        val rt = AppRuntime(doc())
        rt.run(listOf(PpmAction.RequestPermission("camera")))
        assertNull(rt.prompt)
    }

    private fun camDoc() = doc(caps = mapOf("camera" to "Scan meals"))

    @Test fun deniedOverrideResolvesWithoutPromptingAndSetsNothing() {
        val rt = AppRuntime(camDoc())
        rt.overridePermission("camera", PermState.Denied)
        rt.run(listOf(PpmAction.RequestPermission("camera"), PpmAction.SetState("count", "5")))
        assertNull(rt.prompt)
        assertEquals(5.0, rt.vars["count"]) // the rest of the actions keep running
        assertEquals(PermState.Denied, rt.permissionState("camera"))
        assertNotNull(rt.notice) // the shell shows it as a toast
        rt.overridePermission("camera", PermState.NotAsked)
        rt.run(listOf(PpmAction.RequestPermission("camera")))
        assertEquals("camera", rt.prompt?.capability) // nothing was remembered by the denied override
    }

    @Test fun grantedOverrideResolvesWithoutPrompting() {
        val rt = AppRuntime(camDoc())
        rt.overridePermission("camera", PermState.Granted)
        rt.run(listOf(PpmAction.RequestPermission("camera")))
        assertNull(rt.prompt)
        assertNull(rt.notice)
        assertEquals(PermState.Granted, rt.permissionState("camera"))
    }

    @Test fun notAskedOverridePromptsAgainEvenAfterAnAnswer() {
        val rt = AppRuntime(camDoc())
        rt.run(listOf(PpmAction.RequestPermission("camera")))
        rt.answer(true)
        assertEquals(PermState.Granted, rt.permissionState("camera"))
        rt.run(listOf(PpmAction.RequestPermission("camera")))
        assertNull(rt.prompt) // remembered
        rt.overridePermission("camera", PermState.NotAsked)
        assertEquals(PermState.NotAsked, rt.permissionState("camera"))
        rt.run(listOf(PpmAction.RequestPermission("camera")))
        assertEquals("camera", rt.prompt?.capability)
        rt.answer(false)
        assertEquals(PermState.Denied, rt.permissionState("camera")) // the user's answer replaces the override
    }

    @Test fun resetAllPermissionsForgetsOverridesAndAnswers() {
        val rt = AppRuntime(camDoc())
        rt.overridePermission("camera", PermState.Granted)
        rt.resetPermissions()
        assertEquals(PermState.NotAsked, rt.permissionState("camera"))
        rt.run(listOf(PpmAction.RequestPermission("camera")))
        assertEquals("camera", rt.prompt?.capability)
    }

    @Test fun resetReturnsToTheStartScreenWithInitialState() {
        val rt = AppRuntime(doc())
        rt.run(listOf(PpmAction.SetState("count", "9"), PpmAction.Navigate("detail")))
        rt.reset()
        assertEquals("home", rt.current.screenId)
        assertEquals(1, rt.stack.size)
        assertEquals(0.0, rt.vars["count"])
    }

    @Test fun runtimeEventsReachTheConsole() {
        val log = ConsoleLog(clock = { "09:00:00" })
        val rt = AppRuntime(camDoc(), log)
        rt.run(listOf(PpmAction.SetState("count", "3"), PpmAction.Navigate("detail"), PpmAction.RequestPermission("camera")))
        rt.answer(false)
        val lines = log.entries.map { it.source to it.message }
        assertTrue("State" to "\$count = 3" in lines)
        assertTrue("Navigation" to "push home → detail" in lines)
        assertTrue(log.entries.any { it.source == "Capability" && it.level == LogLevel.Warn })
    }

    @Test fun liveEditsKeepStateAndDropVanishedScreens() {
        val rt = AppRuntime(doc())
        rt.run(listOf(PpmAction.SetState("count", "7"), PpmAction.Navigate("detail")))
        val edited = doc(state = listOf(PpmVar("count", "number", 0.0), PpmVar("extra", "boolean", true)))
        rt.update(edited.copy(screens = edited.screens.filter { it.id != "detail" }))
        assertEquals(7.0, rt.vars["count"]) // kept
        assertEquals(true, rt.vars["extra"]) // new variable arrives with its initial value
        assertNull(rt.vars["name"]) // removed variable disappears
        assertEquals("home", rt.current.screenId) // the open screen vanished
        assertTrue(rt.stack.isNotEmpty())
    }

    @Test fun parsesNavigationTabsStateAndCapabilities() {
        val text =
            """{"type":"snapshot","rev":1,"doc":{"name":"A","navigation":{"type":"tabs","startScreen":"s1","tabs":[{"screenId":"s1","label":"One"},{"screenId":"s2"}]},
            "state":[{"name":"n","type":"number","initial":3},{"name":"t","type":"string","initial":"x"},{"name":"b","type":"boolean","initial":true}],
            "capabilities":[{"id":"camera","enabled":true,"reason":"Scan"},{"id":"location","enabled":false}],
            "screens":[{"id":"s1","name":"S1","route":"/s1","root":{"id":"r","type":"Column","name":"R","props":{},"events":{},"children":[]}},
            {"id":"s2","name":"Second","route":"/s2","root":{"id":"r2","type":"Column","name":"R","props":{},"events":{},"children":[]}}]}}"""
        val d = assertNotNull(PpmInterpreter.parseMessage(text)).doc
        assertEquals(listOf(PpmTab("s1", "One"), PpmTab("s2", "Second")), d.tabs)
        assertEquals(listOf(PpmVar("n", "number", 3.0), PpmVar("t", "string", "x"), PpmVar("b", "boolean", true)), d.state)
        assertEquals(mapOf("camera" to "Scan"), d.capabilities)
    }

    @Test fun aListRowsValuesReachTheActionsOfItsTemplate() {
        val rt = AppRuntime(doc())
        rt.run(
            listOf(PpmAction.Navigate("detail", mapOf("id" to "`\${\$item.id}`"))),
            mapOf("id" to 3.0, "title" to "Core"),
        )
        assertEquals("detail", rt.current.screenId)
        assertEquals("3", rt.current.args["id"])
    }

    private fun guarded(
        guards: Map<String, PpmGuard>,
        start: String = "home",
        tabs: List<PpmTab> = emptyList(),
    ) = PpmDoc(
        name = "T",
        startScreenId = start,
        screens =
            listOf("home", "login", "profile", "settings", "a", "b").map {
                PpmScreen(it, it, "/$it", node("root_$it"), guard = guards[it])
            },
        tokens = emptyMap(),
        state = listOf(PpmVar("signedIn", "boolean", false)),
        tabs = tabs,
    )

    private val gate = mapOf("profile" to PpmGuard("\$state.signedIn", "login"))

    @Test fun navigatingToAGuardedScreenRedirectsAndKeepsTheStack() {
        val log = ConsoleLog()
        val rt = AppRuntime(guarded(gate), log)
        rt.run(listOf(PpmAction.Navigate("profile")))
        assertEquals(listOf("home", "login"), rt.stack.map { it.screenId })
        assertTrue(log.entries.any { it.message == "guard: profile → login" })
    }

    @Test fun passingTheGuardArrives() {
        val rt = AppRuntime(guarded(gate))
        rt.run(listOf(PpmAction.SetState("signedIn", "true"), PpmAction.Navigate("profile")))
        assertEquals(listOf("home", "profile"), rt.stack.map { it.screenId })
    }

    @Test fun selectTabRedirectRestartsTheStack() {
        val rt = AppRuntime(guarded(gate))
        rt.run(listOf(PpmAction.Navigate("a")))
        rt.selectTab("profile")
        assertEquals(listOf("login"), rt.stack.map { it.screenId })
    }

    @Test fun aGuardedStartScreenRedirectsAtCreation() {
        val rt = AppRuntime(guarded(mapOf("home" to PpmGuard("\$state.signedIn", "login"))))
        assertEquals(listOf("login"), rt.stack.map { it.screenId })
    }

    @Test fun aRedirectDropsRouteArgs() {
        val rt = AppRuntime(guarded(gate))
        rt.run(listOf(PpmAction.Navigate("profile", mapOf("id" to "`7`"))))
        assertEquals("login", rt.current.screenId)
        assertTrue(rt.current.args.isEmpty())
    }

    @Test fun aCircleOfGuardsStopsAfterEightHops() {
        val circle = mapOf("a" to PpmGuard("false", "b"), "b" to PpmGuard("false", "a"))
        val rt = AppRuntime(guarded(circle))
        rt.run(listOf(PpmAction.Navigate("a")))
        assertEquals(2, rt.stack.size)
        assertEquals("a", rt.current.screenId) // eight hops from a land back on a
    }

    @Test fun anUnevaluableGuardLetsPeopleThrough() {
        val rt = AppRuntime(guarded(mapOf("profile" to PpmGuard("\$state.signedIn +", "login"), "a" to PpmGuard("1 + 1", "login"))))
        rt.run(listOf(PpmAction.Navigate("profile")))
        assertEquals("profile", rt.current.screenId)
        rt.run(listOf(PpmAction.Navigate("a")))
        assertEquals("a", rt.current.screenId)
    }

    @Test fun anUnknownRedirectLetsPeopleThrough() {
        val rt = AppRuntime(guarded(mapOf("profile" to PpmGuard("false", "nowhere"))))
        rt.run(listOf(PpmAction.Navigate("profile")))
        assertEquals("profile", rt.current.screenId)
    }

    @Test fun editsDoNotRerunGuards() {
        val rt = AppRuntime(guarded(emptyMap()))
        rt.run(listOf(PpmAction.Navigate("profile")))
        rt.update(guarded(gate))
        assertEquals("profile", rt.current.screenId)
    }
}
