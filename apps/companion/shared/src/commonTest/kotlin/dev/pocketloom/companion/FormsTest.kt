package dev.pocketloom.companion

import kotlinx.serialization.json.JsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Forms: validators (a table copied from `packages/ppm/src/forms.test.ts`), loading, and runtime behaviour. */
class FormsTest {
    private fun p(vararg kv: Pair<String, Any>): Map<String, JsonPrimitive> =
        kv.associate { (k, v) ->
            k to
                when (v) {
                    is Boolean -> JsonPrimitive(v)
                    is Number -> JsonPrimitive(v)
                    else -> JsonPrimitive(v.toString())
                }
        }

    private class Case(
        val props: Map<String, JsonPrimitive>,
        val value: String,
        val expected: String?,
    )

    @Test fun validatorsMatchTheTypeScriptTable() {
        val cases =
            listOf(
                Case(p("required" to true), "", "Required"),
                Case(p("required" to true), "x", null),
                Case(p("email" to true, "minLength" to "5"), "", null),
                Case(p("email" to true), "a@b.co", null),
                Case(p("email" to true), "a", "Enter a valid email address"),
                Case(p("email" to true), "a@b", "Enter a valid email address"),
                Case(p("email" to true), "a b@c.de", "Enter a valid email address"),
                Case(p("email" to true), "@b.co", "Enter a valid email address"),
                Case(p("email" to true), "a@b..co", "Enter a valid email address"),
                Case(p("minLength" to "3"), "ab", "At least 3 characters"),
                Case(p("maxLength" to 3), "abcd", "At most 3 characters"),
                Case(p("minLength" to "3", "maxLength" to "3"), "abc", null),
                Case(p("min" to "1", "max" to "10"), "abc", "Enter a number"),
                Case(p("min" to "1", "max" to "10"), "0", "Must be at least 1"),
                Case(p("min" to "1", "max" to "10"), "11", "Must be at most 10"),
                Case(p("min" to "1", "max" to "10"), "-0.5", "Must be at least 1"),
                Case(p("min" to "1", "max" to "10"), "5.5", null),
                Case(p("min" to "1"), "1e3", "Enter a number"),
                Case(p("pattern" to "[a-z]+"), "abc", null),
                Case(p("pattern" to "[a-z]+"), "abc1", "Does not match the expected format"),
                Case(p("pattern" to "a|b"), "ab", "Does not match the expected format"),
                Case(p("required" to true, "message" to "Say something"), "", "Say something"),
                Case(p("email" to true, "message" to "Bad"), "x", "Bad"),
                Case(p("email" to true, "minLength" to "20"), "x", "Enter a valid email address"),
                Case(p("pattern" to "[a-"), "x", null),
            )
        for (c in cases) assertEquals(c.expected, validateValue(c.props, c.value), "${c.props} on '${c.value}'")
    }

    @Test fun limitsReadNumbersTypedAsText() {
        assertEquals(12.0, limitOf(JsonPrimitive("12")))
        assertEquals(3.5, limitOf(JsonPrimitive(" 3.5 ")))
        assertNull(limitOf(JsonPrimitive("")))
        assertNull(limitOf(JsonPrimitive("x")))
        assertNull(limitOf(null))
        assertEquals("Must be at least 1.5", validateValue(p("min" to "1.5"), "1"))
    }

    private val formDoc =
        """
        {"type":"snapshot","rev":1,"doc":{"name":"Fitly","navigation":{"startScreen":"s1"},
         "state":[{"name":"status","type":"string","initial":"idle"}],
         "dataSources":[{"name":"signup","fields":[{"name":"id","type":"number"}],"sample":[{"id":11}]}],
         "screens":[{"id":"s1","name":"Home","route":"/home","root":{"id":"r","type":"Column","name":"Root","props":{},"events":{},"children":[
          {"id":"f","type":"Form","name":"SignupForm","props":{"key":"signup","gap":8},
           "events":{"onSubmit":[{"type":"fetch","source":"signup","form":"signup",
              "onSuccess":[{"type":"setState","variable":"status","value":"`signed up`"}],"onError":[]}]},
           "children":[
            {"id":"e","type":"TextField","name":"Email","props":{"field":"email","keyboard":"email","required":true,"email":true,"value":""},"events":{},"children":[]},
            {"id":"pw","type":"TextField","name":"Password","props":{"field":"password","keyboard":"password","required":true,"minLength":"8","value":""},"events":{},"children":[]},
            {"id":"c","type":"TextField","name":"Confirm","props":{"field":"confirm","keyboard":"password","required":true,
              "rule":"${'$'}form.signup.confirm == ${'$'}form.signup.password","ruleMessage":"Passwords do not match","value":""},"events":{},"children":[]},
            {"id":"b","type":"Button","name":"SignUp","props":{"label":"Sign up","submit":true},"events":{},"children":[]}
           ]}
         ]}}]}}
        """.trimIndent()

    private fun doc(): PpmDoc {
        val m = PpmInterpreter.parseMessage(formDoc)
        assertIs<PreviewMessage.Snapshot>(m)
        return m.doc
    }

    @Test fun aFormDocumentLoads() {
        val d = doc()
        val f = d.formDefs.single()
        assertEquals("signup", f.key)
        assertEquals(listOf("email", "password", "confirm"), f.fields.map { it.name })
        val fetch = f.node.events["onSubmit"]!!.single()
        assertIs<PpmAction.Fetch>(fetch)
        assertEquals("signup", fetch.form)
    }

    private fun type(
        rt: AppRuntime,
        field: String,
        text: String,
    ) {
        val f =
            rt.doc.formDefs
                .single()
                .fields
                .first { it.name == field }
        rt.setField("signup", f, text)
    }

    private fun env(
        rt: AppRuntime,
        name: String,
    ) = Expr.evaluate("\$form.signup.$name", rt.env())

    @Test fun errorsShowOnlyAfterTheFieldIsTouched() {
        val rt = AppRuntime(doc())
        assertEquals("", env(rt, "email.error"))
        assertEquals(false, env(rt, "valid"))
        type(rt, "email", "nope")
        assertEquals("Enter a valid email address", env(rt, "email.error"))
        assertEquals("nope", env(rt, "email"))
        assertEquals("", env(rt, "password.error"))
        type(rt, "email", "a@b.co")
        assertEquals("", env(rt, "email.error"))
    }

    @Test fun theRuleComparesFields() {
        val rt = AppRuntime(doc())
        type(rt, "email", "a@b.co")
        type(rt, "password", "longenough")
        type(rt, "confirm", "different")
        assertEquals("Passwords do not match", env(rt, "confirm.error"))
        assertEquals(false, env(rt, "valid"))
        type(rt, "confirm", "longenough")
        assertEquals("", env(rt, "confirm.error"))
        assertEquals(true, env(rt, "valid"))
        // Changing the other field breaks the rule again.
        type(rt, "password", "another-one")
        assertFalse(rt.formValid("signup"))
        assertEquals("Passwords do not match", env(rt, "confirm.error"))
    }

    @Test fun submitIsBlockedWhileInvalidAndRunsOnSubmitWhenValid() {
        val rt = AppRuntime(doc())
        rt.submit("signup")
        assertEquals("idle", rt.vars["status"])
        // Trying to submit shows every error.
        assertEquals("Required", env(rt, "email.error"))
        assertEquals("Required", env(rt, "password.error"))
        type(rt, "email", "a@b.co")
        type(rt, "password", "longenough")
        type(rt, "confirm", "longenough")
        rt.submit("signup")
        assertEquals("signed up", rt.vars["status"])
    }

    @Test fun passwordsNeverReachTheConsole() {
        val log = ConsoleLog()
        val rt = AppRuntime(doc(), log)
        type(rt, "email", "a@b.co")
        type(rt, "password", "hunter2hunter2")
        type(rt, "confirm", "hunter2hunter2")
        rt.submit("signup")
        assertEquals("signed up", rt.vars["status"])
        assertTrue(log.entries.any { it.message.contains("signup.email") })
        assertTrue(log.entries.any { it.message.contains("fetch signup body") })
        assertTrue(log.entries.none { it.message.contains("hunter2") })
        assertNotNull(log.entries.firstOrNull { it.message.contains("password: •••") })
    }

    @Test fun resetClearsTypedText() {
        val rt = AppRuntime(doc())
        type(rt, "email", "a@b.co")
        rt.reset()
        assertEquals("", env(rt, "email"))
        assertEquals("", env(rt, "email.error"))
    }

    @Test fun unknownFormsAndFieldsDoNotBreakExpressions() {
        val rt = AppRuntime(doc())
        assertNull(Expr.evaluate("\$form.nope.x", rt.env()))
        assertFalse(rt.formValid("nope"))
    }
}
