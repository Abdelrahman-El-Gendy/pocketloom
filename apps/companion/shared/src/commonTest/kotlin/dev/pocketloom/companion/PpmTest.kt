package dev.pocketloom.companion

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class PpmTest {
    private fun doc(
        title: String = "Hi",
        extra: String = "",
    ) = """
      {"name":"Fitly","theme":{"tokens":{"primary":"#4F46E5"}},
       "navigation":{"startScreen":"s1"},
       "screens":[
        {"id":"s1","name":"Home","route":"/home","root":{"id":"r","type":"Column","name":"Root","props":{"gap":4},"events":{},"children":[
           {"id":"t","type":"Text","name":"T","props":{"text":"$title","size":18},"events":{},"children":[]},
           {"id":"b","type":"Button","name":"B","props":{"label":"Go"},"events":{"onClick":[{"type":"navigate","to":"s2"},{"type":"vibrate"}]},"children":[]}
           $extra
        ]}},
        {"id":"s2","name":"Two","route":"/two","root":{"id":"r2","type":"Column","name":"R2","props":{},"events":{},"children":[]}}
       ]}"""

    private fun msg(
        type: String,
        rev: Int,
        title: String = "Hi",
    ) = """{"type":"$type","rev":$rev,"doc":${doc(title)}}"""

    @Test fun parsesSnapshotIntoTree() {
        val m = PpmInterpreter.parseMessage(msg("snapshot", 1))
        assertIs<PreviewMessage.Snapshot>(m)
        assertEquals("Fitly", m.doc.name)
        assertEquals("s1", m.doc.startScreenId)
        assertEquals(2, m.doc.screens.size)
        val root = m.doc.screen("s1")!!.root
        assertEquals("Column", root.type)
        assertEquals(4.0, root.number("gap"))
        assertEquals("Hi", root.children[0].string("text"))
        assertEquals("#4F46E5", m.doc.tokens["primary"])
    }

    @Test fun parsesActionsAndMarksUnknownAsUnsupported() {
        val m = PpmInterpreter.parseMessage(msg("snapshot", 1))!!
        val actions =
            m.doc
                .screen("s1")!!
                .root.children[1]
                .events
                .getValue("onClick")
        assertEquals(PpmAction.Navigate("s2"), actions[0])
        assertIs<PpmAction.Unsupported>(actions[1])
    }

    @Test fun patchMessageCarriesTheUpdatedDocument() {
        val m = PpmInterpreter.parseMessage(msg("patch", 2, title = "Updated"))
        assertIs<PreviewMessage.Patch>(m)
        assertEquals(2, m.rev)
        assertEquals(
            "Updated",
            m.doc
                .screen("s1")!!
                .root.children[0]
                .string("text"),
        )
    }

    @Test fun ignoresMalformedAndUnknownMessages() {
        assertNull(PpmInterpreter.parseMessage("not json"))
        assertNull(PpmInterpreter.parseMessage("""{"type":"other","rev":1,"doc":{}}"""))
        assertNull(PpmInterpreter.parseMessage("""{"type":"snapshot","rev":1}"""))
    }

    @Test fun unknownNodeTypesAndPropsDoNotBreakParsing() {
        val extra = """,""" + """{"id":"x","type":"HologramView","name":"X","props":{"weird":{"nested":1}},"events":{},"children":[]}"""
        val m =
            PpmInterpreter.parseDoc(
                kotlinx.serialization.json.Json.parseToJsonElement(doc(extra = extra)).let {
                    it as kotlinx.serialization.json.JsonObject
                },
            )
        val n = assertNotNull(m.screen("s1")).root.children.last()
        assertEquals("HologramView", n.type)
        assertTrue(n.props.isEmpty())
    }

    @Test fun buildsWebSocketUrls() {
        assertEquals("ws://10.0.2.2:8081/v1/preview/ws?code=ABC234", previewWsUrl("http://10.0.2.2:8081/", " abc234 "))
        assertEquals("wss://api.example.com/v1/preview/ws?code=ABC234", previewWsUrl("https://api.example.com", "ABC234"))
        assertEquals("ws://localhost:8081/v1/preview/ws?code=ABC234", previewWsUrl("localhost:8081", "abc234"))
    }

    @Test fun parsesCollectionsAndCoercesRowsToTheirFields() {
        val text =
            """{"type":"snapshot","rev":1,"doc":{"name":"A","navigation":{"startScreen":"s1"},
            "collections":[{"id":"c","name":"tasks","fields":[{"name":"title","type":"string"},{"name":"points","type":"number"},{"name":"done","type":"boolean"}],
            "rows":[{"title":"Run","points":3,"done":true},{"title":"Rest","extra":9},{"points":"oops"}]}],
            "screens":[{"id":"s1","name":"S1","route":"/s1","root":{"id":"r","type":"Column","name":"R","props":{},"events":{},"children":[]}}]}}"""
        val d = assertNotNull(PpmInterpreter.parseMessage(text)).doc
        val rows = assertNotNull(d.collection("tasks")).rows
        assertEquals(mapOf("title" to "Run", "points" to 3.0, "done" to true), rows[0])
        // Missing fields get the type's zero, undeclared ones are dropped, a wrong type falls back to zero.
        assertEquals(mapOf("title" to "Rest", "points" to 0.0, "done" to false), rows[1])
        assertEquals(mapOf("title" to "", "points" to 0.0, "done" to false), rows[2])
        assertNull(d.collection("nope"))
    }

    @Test fun parsesDataSourcesAsSampleRowsAndFetchActions() {
        val text =
            """{"type":"snapshot","rev":1,"doc":{"name":"A","navigation":{"startScreen":"s1"},
            "dataSources":[{"id":"d","name":"users","baseUrl":"https://x.dev","fields":[{"name":"name","type":"string"},{"name":"id","type":"number"}],
            "sample":[{"name":"Ada","id":1},{"name":"Bo"}]}],
            "screens":[{"id":"s1","name":"S1","route":"/s1","root":{"id":"r","type":"Button","name":"R","props":{},
            "events":{"onClick":[{"type":"fetch","source":"users","onSuccess":[{"type":"goBack"}],"onError":[{"type":"goBack"},{"type":"goBack"}]}]},"children":[]}}]}}"""
        val d = assertNotNull(PpmInterpreter.parseMessage(text)).doc
        val rows = assertNotNull(d.collection("users")).rows
        assertEquals(mapOf("name" to "Ada", "id" to 1.0), rows[0])
        assertEquals(mapOf("name" to "Bo", "id" to 0.0), rows[1])
        val fetch =
            assertIs<PpmAction.Fetch>(
                d.screens[0]
                    .root.events
                    .getValue("onClick")[0],
            )
        assertEquals(listOf(1, 2), listOf(fetch.onSuccess.size, fetch.onError.size))
        assertEquals(emptyList(), d.collections)
    }

    @Test fun documentsWithoutCollectionsStillParse() {
        val m = PpmInterpreter.parseMessage(msg("snapshot", 1))
        assertIs<PreviewMessage.Snapshot>(m)
        assertEquals(emptyList(), m.doc.collections)
    }

    @Test fun themeScaleTokensAreClampedAndDefaultToTheUnthemedLook() {
        fun docWith(tokens: Map<String, String>) = PpmDoc("T", "s", emptyList(), tokens)
        val plain = docWith(emptyMap())
        assertEquals(listOf(1.0, 1.0, 0.0, "system"), listOf(plain.spacing, plain.textScale, plain.elevation, plain.fontFamily))
        val themed = docWith(mapOf("spacing" to "9", "textScale" to "1.25", "elevation" to "-4", "fontFamily" to "serif"))
        assertEquals(listOf(2.0, 1.25, 0.0, "serif"), listOf(themed.spacing, themed.textScale, themed.elevation, themed.fontFamily))
        val junk = docWith(mapOf("spacing" to "abc", "fontFamily" to "Comic"))
        assertEquals(listOf(1.0, "system"), listOf(junk.spacing, junk.fontFamily))
    }

    @Test fun drawerNavigationKeepsItsDestinationsAndStacksStayStacks() {
        fun nav(type: String) =
            """{"type":"snapshot","rev":1,"doc":{"name":"A","navigation":{"type":"$type","startScreen":"s1","tabs":[{"screenId":"s1","label":"One","icon":"home"},{"screenId":"s2","label":"Two"}]},
            "screens":[{"id":"s1","name":"S1","route":"/s1","root":{"id":"r","type":"Column","name":"R","props":{},"events":{},"children":[]}},
            {"id":"s2","name":"S2","route":"/s2","root":{"id":"r2","type":"Column","name":"R","props":{},"events":{},"children":[]}}]}}"""
        val drawer = assertNotNull(PpmInterpreter.parseMessage(nav("drawer"))).doc
        assertEquals("drawer", drawer.navigation)
        assertEquals(listOf(PpmTab("s1", "One", "home"), PpmTab("s2", "Two")), drawer.tabs)
        assertEquals("tabs", assertNotNull(PpmInterpreter.parseMessage(nav("tabs"))).doc.navigation)
        val stack = assertNotNull(PpmInterpreter.parseMessage(nav("stack"))).doc
        assertEquals("stack", stack.navigation)
        assertEquals(emptyList(), stack.tabs)
    }

    @Test fun modalPresentationIsParsedAndDefaultsToPush() {
        val msg =
            """{"type":"snapshot","rev":1,"doc":{"name":"A","navigation":{"type":"stack","startScreen":"s1","tabs":[]},
            "screens":[{"id":"s1","name":"S1","route":"/s1","root":{"id":"r","type":"Column","name":"R","props":{},"events":{},"children":[]}},
            {"id":"s2","name":"S2","route":"/s2","presentation":"modal","root":{"id":"r2","type":"Column","name":"R","props":{},"events":{},"children":[]}}]}}"""
        val doc = assertNotNull(PpmInterpreter.parseMessage(msg)).doc
        assertEquals("push", doc.screen("s1")?.presentation)
        assertEquals("modal", doc.screen("s2")?.presentation)
    }

    @Test fun guardIsParsedWhenPresentAndNullWhenAbsent() {
        val msg =
            """{"type":"snapshot","rev":1,"doc":{"name":"A","navigation":{"type":"stack","startScreen":"s1","tabs":[]},
            "screens":[{"id":"s1","name":"S1","route":"/s1","root":{"id":"r","type":"Column","name":"R","props":{},"events":{},"children":[]}},
            {"id":"s2","name":"S2","route":"/s2","guard":{"when":"${'$'}state.signedIn","redirectTo":"s1"},"root":{"id":"r2","type":"Column","name":"R","props":{},"events":{},"children":[]}}]}}"""
        val doc = assertNotNull(PpmInterpreter.parseMessage(msg)).doc
        assertNull(doc.screen("s1")?.guard)
        assertEquals(PpmGuard("\$state.signedIn", "s1"), doc.screen("s2")?.guard)
    }
}
