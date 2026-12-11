package dev.pocketloom.companion

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

internal class Entry(
    val screenId: String,
    val args: Map<String, String> = emptyMap(),
)

internal class PermissionPrompt(
    val capability: String,
    val reason: String,
)

/**
 * The running preview: state values, back stack and permission answers. Survives live document edits:
 * variables keep their values, and screens that disappeared are popped.
 */
internal class AppRuntime(
    doc: PpmDoc,
) {
    var doc by mutableStateOf(doc)
        private set
    val vars = mutableStateMapOf<String, Any>()
    val stack = mutableStateListOf(Entry(doc.startScreenId))
    var prompt by mutableStateOf<PermissionPrompt?>(null)
        private set
    private val answered = mutableMapOf<String, Boolean>()

    init {
        update(doc)
    }

    /** Applies an edited document without resetting what the user did. */
    fun update(next: PpmDoc) {
        doc = next
        val names = next.state.map { it.name }.toSet()
        vars.keys.filterNot { it in names }.forEach { vars.remove(it) }
        next.state.forEach { v ->
            val have = vars[v.name]
            val fits =
                when (v.type) {
                    "number" -> have is Double
                    "boolean" -> have is Boolean
                    else -> have is String
                }
            if (!fits) vars[v.name] = v.initial
        }
        stack.removeAll { next.screen(it.screenId) == null }
        if (stack.isEmpty()) stack.add(Entry(next.startScreenId))
    }

    val current: Entry get() = stack.last()
    val canGoBack: Boolean get() = stack.size > 1

    /** What expressions on the current screen can read. */
    fun env(): Map<String, Any> = vars.toMap() + current.args.mapKeys { "route.${it.key}" }

    fun back() {
        if (prompt == null && canGoBack) stack.removeAt(stack.lastIndex)
    }

    fun selectTab(screenId: String) {
        if (prompt != null) return
        stack.clear()
        stack.add(Entry(screenId))
    }

    fun answer(allow: Boolean) {
        prompt?.let { answered[it.capability] = allow }
        prompt = null
    }

    fun run(actions: List<PpmAction>?) {
        if (prompt != null) return
        for (a in actions.orEmpty()) {
            if (prompt != null) break
            when (a) {
                is PpmAction.Navigate -> {
                    if (doc.screen(a.toScreenId) == null) continue
                    val env = env()
                    val args = a.args.mapNotNull { (k, src) -> Expr.evaluate(src, env)?.let { k to Expr.show(it) } }.toMap()
                    stack.add(Entry(a.toScreenId, args))
                }
                PpmAction.GoBack -> back()
                is PpmAction.SetState -> {
                    val v = doc.state.firstOrNull { it.name == a.variable } ?: continue
                    val value = Expr.evaluate(a.value, env()) ?: continue
                    val ok =
                        when (v.type) {
                            "number" -> value is Double
                            "boolean" -> value is Boolean
                            else -> value is String
                        }
                    if (ok) vars[v.name] = value
                }
                is PpmAction.RequestPermission -> {
                    val reason = doc.capabilities[a.capability] ?: continue
                    if (a.capability !in answered) prompt = PermissionPrompt(a.capability, reason)
                }
                is PpmAction.Unsupported -> Unit
            }
        }
    }
}
