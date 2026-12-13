package dev.pocketloom.companion

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * The Pocketloom expression language, interpreted: `$state.x`, `$route.x`, backtick templates, + - * / comparisons,
 * && || !, and upper/lower/length/min/max/isEmpty. Values are String, Double or Boolean.
 * Mirrors `packages/expression`; invalid input yields null instead of throwing.
 */
internal object Expr {
    /** Formats a number the way the editor does: 3, not 3.0. */
    fun fmt(d: Double): String = if (d.isFinite() && d % 1.0 == 0.0 && abs(d) < 1e15) d.toLong().toString() else d.toString()

    fun show(v: Any?): String =
        when (v) {
            is Double -> fmt(v)
            null -> ""
            else -> v.toString()
        }

    fun isBinding(v: String) = v.startsWith("=") && !v.startsWith("==")

    /** A prop value as display text: a binding is evaluated (null if it fails), a literal drops one "=" of an escape. */
    fun text(
        v: String,
        env: Map<String, Any>,
    ): String =
        when {
            isBinding(v) -> evaluate(v.substring(1), env)?.let(::show) ?: v
            v.startsWith("==") -> v.substring(1)
            else -> v
        }

    fun evaluate(
        src: String,
        env: Map<String, Any>,
    ): Any? =
        try {
            val p = Parser(lex(src))
            val e = p.expr(0)
            if (p.peek().t != T.EOF) null else eval(e, env)
        } catch (_: ExprError) {
            null
        }

    private class ExprError(
        message: String,
    ) : Exception(message)

    private enum class T { NUM, STR, ID, STATE, OP, TPL, EOF }

    private class Tok(
        val t: T,
        val v: String,
    )

    private sealed interface N {
        data class Lit(
            val v: Any,
        ) : N

        data class Ref(
            val name: String,
        ) : N

        data class Un(
            val op: String,
            val e: N,
        ) : N

        data class Bin(
            val op: String,
            val l: N,
            val r: N,
        ) : N

        data class Call(
            val fn: String,
            val args: List<N>,
        ) : N

        data class Tpl(
            val parts: List<Any>,
        ) : N
    }

    private fun lex(src: String): List<Tok> {
        val out = mutableListOf<Tok>()
        var i = 0
        while (i < src.length) {
            val c = src[i]
            when {
                c.isWhitespace() -> i++
                c.isDigit() -> {
                    var j = i
                    while (j < src.length && (src[j].isDigit() || src[j] == '.')) j++
                    out.add(Tok(T.NUM, src.substring(i, j)))
                    i = j
                }
                c == '"' || c == '\'' -> {
                    var j = i + 1
                    val sb = StringBuilder()
                    while (j < src.length && src[j] != c) {
                        if (src[j] == '\\') j++
                        if (j < src.length) sb.append(src[j])
                        j++
                    }
                    if (j >= src.length) throw ExprError("Unterminated string")
                    out.add(Tok(T.STR, sb.toString()))
                    i = j + 1
                }
                c == '`' -> {
                    val j = src.indexOf('`', i + 1)
                    if (j < 0) throw ExprError("Unterminated template")
                    out.add(Tok(T.TPL, src.substring(i + 1, j)))
                    i = j + 1
                }
                c == '$' -> {
                    var j = i + 1
                    while (j < src.length && (src[j].isLetterOrDigit() || src[j] == '_' || src[j] == '.')) j++
                    val name = src.substring(i, j)
                    when {
                        name.startsWith("\$route.") && name.length > 7 -> out.add(Tok(T.STATE, "route." + name.substring(7)))
                        name.startsWith("\$state.") && name.length > 7 -> out.add(Tok(T.STATE, name.substring(7)))
                        name.startsWith("\$item.") && name.length > 6 -> out.add(Tok(T.STATE, "item." + name.substring(6)))
                        FORM_REF.matches(name) -> out.add(Tok(T.STATE, "form." + name.substring(6)))
                        DATA_REF.matches(name) -> out.add(Tok(T.STATE, "data." + name.substring(6)))
                        else -> throw ExprError(
                            "Expected \$state.<name>, \$route.<param>, \$item.<field>, \$data.<source>.loading|error|count or \$form.<form>.<field>|valid",
                        )
                    }
                    i = j
                }
                c.isLetter() || c == '_' -> {
                    var j = i
                    while (j < src.length && (src[j].isLetterOrDigit() || src[j] == '_')) j++
                    out.add(Tok(T.ID, src.substring(i, j)))
                    i = j
                }
                else -> {
                    val two = if (i + 1 < src.length) src.substring(i, i + 2) else ""
                    if (two in setOf("==", "!=", "<=", ">=", "&&", "||")) {
                        out.add(Tok(T.OP, two))
                        i += 2
                    } else if (c in "+-*/<>!(),") {
                        out.add(Tok(T.OP, c.toString()))
                        i++
                    } else {
                        throw ExprError("Unexpected character")
                    }
                }
            }
        }
        out.add(Tok(T.EOF, ""))
        return out
    }

    private val DATA_REF = Regex("""\${'$'}data\.[A-Za-z_][A-Za-z0-9_]*\.(loading|error|count)""")

    private val FORM_REF = Regex("""\${'$'}form\.[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*(\.error)?""")

    private val PREC =
        mapOf(
            "||" to 1,
            "&&" to 2,
            "==" to 3,
            "!=" to 3,
            "<" to 4,
            ">" to 4,
            "<=" to 4,
            ">=" to 4,
            "+" to 5,
            "-" to 5,
            "*" to 6,
            "/" to 6,
        )

    private class Parser(
        private val toks: List<Tok>,
    ) {
        private var p = 0

        fun peek() = toks[p]

        private fun next() = toks[p++]

        private fun expect(v: String) {
            val t = next()
            if (t.t != T.OP || t.v != v) throw ExprError("Expected '$v'")
        }

        private fun primary(): N {
            val t = next()
            return when (t.t) {
                T.NUM -> N.Lit(t.v.toDoubleOrNull() ?: throw ExprError("Bad number"))
                T.STR -> N.Lit(t.v)
                T.STATE -> N.Ref(t.v)
                T.TPL -> template(t.v)
                T.ID -> {
                    if (t.v == "true" || t.v == "false") return N.Lit(t.v == "true")
                    if (peek().t == T.OP && peek().v == "(") {
                        next()
                        val args = mutableListOf<N>()
                        if (!(peek().t == T.OP && peek().v == ")")) {
                            args.add(expr(0))
                            while (peek().t == T.OP && peek().v == ",") {
                                next()
                                args.add(expr(0))
                            }
                        }
                        expect(")")
                        N.Call(t.v, args)
                    } else {
                        throw ExprError("Unknown identifier")
                    }
                }
                T.OP ->
                    when (t.v) {
                        "(" -> expr(0).also { expect(")") }
                        "!", "-" -> N.Un(t.v, primary())
                        else -> throw ExprError("Unexpected '${t.v}'")
                    }
                T.EOF -> throw ExprError("Unexpected end")
            }
        }

        private fun template(s: String): N {
            val parts = mutableListOf<Any>()
            var last = 0
            for (m in Regex("\\$\\{([^}]*)\\}").findAll(s)) {
                if (m.range.first > last) parts.add(s.substring(last, m.range.first))
                val inner = Parser(lex(m.groupValues[1]))
                parts.add(inner.expr(0))
                last = m.range.last + 1
            }
            if (last < s.length) parts.add(s.substring(last))
            return N.Tpl(parts)
        }

        fun expr(min: Int): N {
            var l = primary()
            while (true) {
                val t = peek()
                val pr = if (t.t == T.OP) PREC[t.v] else null
                if (pr == null || pr < min) break
                next()
                val r = expr(pr + 1)
                l = N.Bin(t.v, l, r)
            }
            return l
        }
    }

    private fun num(v: Any?): Double =
        when (v) {
            is Double -> v
            is Boolean -> if (v) 1.0 else 0.0
            is String -> v.toDoubleOrNull() ?: Double.NaN
            else -> Double.NaN
        }

    private fun truthy(v: Any?): Boolean = v == true

    private fun eval(
        n: N,
        env: Map<String, Any>,
    ): Any =
        when (n) {
            is N.Lit -> n.v
            is N.Ref -> env[n.name] ?: throw ExprError("Unknown ${n.name}")
            is N.Un -> eval(n.e, env).let { if (n.op == "!") !truthy(it) else -num(it) }
            is N.Tpl -> n.parts.joinToString("") { if (it is String) it else show(eval(it as N, env)) }
            is N.Call -> {
                val a = n.args.map { eval(it, env) }
                when (n.fn) {
                    "upper" -> show(a[0]).uppercase()
                    "lower" -> show(a[0]).lowercase()
                    "length" -> show(a[0]).length.toDouble()
                    "isEmpty" -> show(a[0]).isEmpty()
                    "min" -> min(num(a[0]), num(a[1]))
                    "max" -> max(num(a[0]), num(a[1]))
                    else -> throw ExprError("Unknown function")
                }
            }
            is N.Bin -> {
                if (n.op == "&&") {
                    truthy(eval(n.l, env)) && truthy(eval(n.r, env))
                } else if (n.op == "||") {
                    truthy(eval(n.l, env)) || truthy(eval(n.r, env))
                } else {
                    val l = eval(n.l, env)
                    val r = eval(n.r, env)
                    when (n.op) {
                        "+" -> if (l is Double && r is Double) l + r else show(l) + show(r)
                        "-" -> num(l) - num(r)
                        "*" -> num(l) * num(r)
                        "/" -> num(l) / num(r)
                        "==" -> l == r
                        "!=" -> l != r
                        "<" -> cmp(l, r) < 0
                        ">" -> cmp(l, r) > 0
                        "<=" -> cmp(l, r) <= 0
                        else -> cmp(l, r) >= 0
                    }
                }
            }
        }

    @Suppress("UNCHECKED_CAST")
    private fun cmp(
        l: Any,
        r: Any,
    ): Int = if (l is Double && r is Double) l.compareTo(r) else show(l).compareTo(show(r))
}
