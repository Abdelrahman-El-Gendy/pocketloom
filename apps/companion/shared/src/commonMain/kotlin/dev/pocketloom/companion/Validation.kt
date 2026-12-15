package dev.pocketloom.companion

import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull

private val EMAIL = Regex("^[^\\s@]+@[^\\s@.]+(\\.[^\\s@.]+)+$")

internal fun isValidEmail(email: String): Boolean = EMAIL.matches(email.trim())

/** The text under the field on Sign in, or null when the address is fine. */
internal fun emailError(email: String): String? =
    when {
        isValidEmail(email) -> null
        email.isBlank() -> "Enter your work email to get a sign-in link."
        else -> "That email looks incomplete. Check for typos."
    }

// Form field validators. Mirrors `validateValue` in `packages/ppm/src/forms.ts`: same order, same texts.

private val FORM_EMAIL = Regex("^[^\\s@]+@[^\\s@.]+(\\.[^\\s@.]+)+$")
private val FORM_NUMBER = Regex("^-?\\d+(\\.\\d+)?$")

private fun JsonPrimitive?.isTrue() = this != null && !isString && booleanOrNull == true

private fun JsonPrimitive?.text(): String = this?.contentOrNull.orEmpty()

/** A validator limit typed as text in the inspector: a number, or null when blank or not a number. */
internal fun limitOf(v: JsonPrimitive?): Double? {
    if (v == null) return null
    if (!v.isString) return v.doubleOrNull?.takeIf { it.isFinite() }
    val t = v.content.trim()
    return if (FORM_NUMBER.matches(t)) t.toDouble() else null
}

/** The pattern must match the whole value; a pattern that does not compile never blocks a value. */
internal fun patternMatches(
    src: String,
    value: String,
): Boolean = runCatching { Regex(src).matches(value) }.getOrDefault(true)

/**
 * The first built-in validator that [value] fails, as the text shown under the field, or null when it passes.
 * Order: required, email, range (needs a number), length, pattern. Empty optional fields pass.
 * A `message` prop replaces the text of any of these.
 */
internal fun validateValue(
    props: Map<String, JsonPrimitive>,
    value: String,
): String? {
    val custom = props["message"].text()

    fun fail(text: String) = custom.ifEmpty { text }
    if (value.isEmpty()) return if (props["required"].isTrue()) fail("Required") else null
    if (props["email"].isTrue() && !FORM_EMAIL.matches(value)) return fail("Enter a valid email address")
    val lo = limitOf(props["min"])
    val hi = limitOf(props["max"])
    if (lo != null || hi != null) {
        if (!FORM_NUMBER.matches(value)) return fail("Enter a number")
        val n = value.toDouble()
        if (lo != null && n < lo) return fail("Must be at least ${Expr.fmt(lo)}")
        if (hi != null && n > hi) return fail("Must be at most ${Expr.fmt(hi)}")
    }
    val minLen = limitOf(props["minLength"])
    if (minLen != null && value.length < minLen) return fail("At least ${Expr.fmt(minLen)} characters")
    val maxLen = limitOf(props["maxLength"])
    if (maxLen != null && value.length > maxLen) return fail("At most ${Expr.fmt(maxLen)} characters")
    val pat = props["pattern"].text()
    if (pat.isNotEmpty() && !patternMatches(pat, value)) return fail("Does not match the expected format")
    return null
}

/** One field of a [PpmNode] `Form`: its name and the `TextField` node that carries the validator props. */
internal class FormField(
    val name: String,
    val node: PpmNode,
)

/** A `Form` node with a key and the named `TextField`s inside it. */
internal class FormDef(
    val key: String,
    val node: PpmNode,
    val fields: List<FormField>,
)

/** The forms of a document, in screen order. A form without a key, and a field without a name, are skipped. */
internal fun formsOf(doc: PpmDoc): List<FormDef> {
    val out = mutableListOf<FormDef>()

    fun visit(
        n: PpmNode,
        into: MutableList<FormField>?,
    ) {
        var scope = into
        if (n.type == "Form") {
            val key = n.string("key")
            scope = if (key.isNotEmpty()) mutableListOf() else null
            if (scope != null) out.add(FormDef(key, n, scope))
        } else if (n.type == "TextField" && scope != null) {
            val name = n.string("field")
            if (name.isNotEmpty()) scope.add(FormField(name, n))
        }
        n.children.forEach { visit(it, scope) }
    }
    doc.screens.forEach { visit(it.root, null) }
    return out
}
