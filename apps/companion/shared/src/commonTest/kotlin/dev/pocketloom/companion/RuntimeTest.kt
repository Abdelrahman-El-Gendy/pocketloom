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
}
