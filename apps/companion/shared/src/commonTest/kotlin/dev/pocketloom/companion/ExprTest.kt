package dev.pocketloom.companion

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class ExprTest {
    private val env = mapOf<String, Any>("name" to "Ana", "count" to 2.0, "done" to false, "route.id" to "7")

    private fun ev(s: String) = Expr.evaluate(s, env)

    @Test fun arithmeticPrecedence() = assertEquals(7.0, ev("1 + 2 * 3"))

    @Test fun unaryAndParens() = assertEquals(-6.0, ev("-(1 + 2) * 2"))

    @Test fun stateAndRoute() {
        assertEquals("Ana", ev("\$state.name"))
        assertEquals("7", ev("\$route.id"))
    }

    @Test fun templatesFormatWholeNumbersWithoutDecimals() =
        assertEquals("Hi Ana! Workouts: 2", ev("`Hi \${\$state.name}! Workouts: \${\$state.count}`"))

    @Test fun booleanLogic() {
        assertEquals(true, ev("\$state.count >= 2 && !\$state.done"))
        assertEquals(false, ev("\$state.done || \$state.count < 1"))
    }

    @Test fun functions() {
        assertEquals("ANA", ev("upper(\$state.name)"))
        assertEquals(3.0, ev("length(\$state.name)"))
        assertEquals(5.0, ev("max(\$state.count, 5)"))
        assertEquals(true, ev("isEmpty('')"))
    }

    @Test fun plusConcatenatesWhenEitherSideIsText() = assertEquals("Ana2", ev("\$state.name + \$state.count"))

    @Test fun invalidInputIsNullNotAnException() {
        assertNull(ev("\$state.nope"))
        assertNull(ev("1 +"))
        assertNull(ev("`unterminated"))
        assertNull(ev("foo(1)"))
    }

    @Test fun bindingsAndEscapes() {
        assertEquals("Count: 2", Expr.text("=`Count: \${\$state.count}`", env))
        assertEquals("=literal", Expr.text("==literal", env))
        assertEquals("plain", Expr.text("plain", env))
        // A broken binding shows its source rather than disappearing.
        assertEquals("=\$state.nope", Expr.text("=\$state.nope", env))
    }

    @Test fun itemFieldsReadTheListRow() {
        val row = mapOf<String, Any>("item.title" to "Run", "item.points" to 3.0)
        assertEquals("Run", Expr.evaluate("\$item.title", row))
        assertEquals("Run (3)", Expr.evaluate("`\${\$item.title} (\${\$item.points})`", row))
        assertEquals(4.0, Expr.evaluate("\$item.points + 1", row))
    }

    @Test fun itemOutsideAListEvaluatesToNothing() = assertNull(Expr.evaluate("\$item.title", env))
}
