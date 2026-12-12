package dev.pocketloom.companion

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

private const val MAX_REDIRECTS = 8

internal class Entry(
    val screenId: String,
    val args: Map<String, String> = emptyMap(),
)

/** What the preview knows about one capability: Not asked prompts on the next request. */
internal enum class PermState(
    val label: String,
) {
    Granted("Granted"),
    Denied("Denied"),
    NotAsked("Not asked"),
}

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
    private val log: ConsoleLog = ConsoleLog(),
) {
    var doc by mutableStateOf(doc)
        private set
    val vars = mutableStateMapOf<String, Any>()
    val stack = mutableStateListOf(Entry(doc.startScreenId))
    var prompt by mutableStateOf<PermissionPrompt?>(null)
        private set
    private val answered = mutableStateMapOf<String, Boolean>()

    /** Forced states from the Permission states screen. They win over [answered] and never prompt (except Not asked). */
    private val overrides = mutableStateMapOf<String, PermState>()

    /** A short message for the toast the shell shows (for example a denied capability). */
    var notice by mutableStateOf<String?>(null)

    init {
        update(doc)
        stack[0] = arrive(doc.startScreenId, emptyMap())
    }

    /**
     * Arriving at [screenId]: while its guard is false, moves to the redirect (up to [MAX_REDIRECTS] hops).
     * A redirect carries no route args. Guards that can't be evaluated, or point nowhere, let people through.
     */
    private fun arrive(
        screenId: String,
        args: Map<String, String>,
    ): Entry {
        var id = screenId
        var hopped = false
        repeat(MAX_REDIRECTS) {
            val s = doc.screen(id)
            val g = s?.guard ?: return@repeat
            val passes = Expr.evaluate(g.`when`, vars.toMap()) as? Boolean ?: true
            val target = doc.screen(g.redirectTo)
            if (passes || target == null) return Entry(id, if (hopped) emptyMap() else args)
            log.info("Navigation", "guard: ${s.name} → ${target.name}")
            id = target.id
            hopped = true
        }
        return Entry(id, if (hopped) emptyMap() else args)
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
    fun env(): Map<String, Any> = vars.toMap() + current.args.mapKeys { "route.${it.key}" } + dataEnv()

    /** `$data.<source>.loading|error|count`: preview sources answer at once with their sample rows. */
    private fun dataEnv(): Map<String, Any> =
        doc.dataSources
            .flatMap {
                listOf(
                    "data.${it.name}.loading" to false,
                    "data.${it.name}.error" to false,
                    "data.${it.name}.count" to it.rows.size.toDouble(),
                )
            }.toMap()

    fun back() {
        if (prompt == null && canGoBack) stack.removeAt(stack.lastIndex)
    }

    /** The state of [capability] as the Permission states screen shows it. */
    fun permissionState(capability: String): PermState =
        overrides[capability] ?: when (answered[capability]) {
            true -> PermState.Granted
            false -> PermState.Denied
            null -> PermState.NotAsked
        }

    /** Forces a state. Not asked also forgets the remembered answer so the next request prompts again. */
    fun overridePermission(
        capability: String,
        state: PermState,
    ) {
        if (state == PermState.NotAsked) answered.remove(capability)
        overrides[capability] = state
        log.info("Capability", "$capability forced to ${state.label.lowercase()}")
    }

    fun resetPermissions() {
        overrides.clear()
        answered.clear()
        log.info("Capability", "all permissions reset to not asked")
    }

    /** Back to the start screen with the initial state values; remembered permission answers stay. */
    fun reset() {
        prompt = null
        vars.clear()
        doc.state.forEach { vars[it.name] = it.initial }
        stack.clear()
        stack.add(arrive(doc.startScreenId, emptyMap()))
        log.info("PreviewRuntime", "state reset")
    }

    fun selectTab(screenId: String) {
        if (prompt != null) return
        stack.clear()
        stack.add(arrive(screenId, emptyMap()))
    }

    fun answer(allow: Boolean) {
        prompt?.let {
            answered[it.capability] = allow
            overrides.remove(it.capability)
            if (allow) {
                log.info("Capability", "${it.capability} granted")
            } else {
                log.warn("Capability", "${it.capability} denied by user")
            }
        }
        prompt = null
    }

    /** Runs [actions]; [item] is the list row the event came from, readable as `$item.<field>`. */
    fun run(
        actions: List<PpmAction>?,
        item: Map<String, Any> = emptyMap(),
    ) {
        if (prompt != null) return
        for (a in actions.orEmpty()) {
            if (prompt != null) break
            when (a) {
                is PpmAction.Navigate -> {
                    if (doc.screen(a.toScreenId) == null) continue
                    val env = env() + item.mapKeys { "item.${it.key}" }
                    val args = a.args.mapNotNull { (k, src) -> Expr.evaluate(src, env)?.let { k to Expr.show(it) } }.toMap()
                    log.info("Navigation", "push ${current.screenId} → ${a.toScreenId}")
                    stack.add(arrive(a.toScreenId, args))
                }
                PpmAction.GoBack -> {
                    log.info("Navigation", "pop ${current.screenId}")
                    back()
                }
                is PpmAction.SetState -> {
                    val v = doc.state.firstOrNull { it.name == a.variable } ?: continue
                    val value = Expr.evaluate(a.value, env() + item.mapKeys { "item.${it.key}" }) ?: continue
                    val ok =
                        when (v.type) {
                            "number" -> value is Double
                            "boolean" -> value is Boolean
                            else -> value is String
                        }
                    if (ok) {
                        vars[v.name] = value
                        log.info("State", "\$${v.name} = ${Expr.show(value)}")
                    } else {
                        log.warn("State", "\$${v.name} expects ${v.type}, ignored ${Expr.show(value)}")
                    }
                }
                is PpmAction.RequestPermission -> {
                    val reason = doc.capabilities[a.capability] ?: continue
                    when (overrides[a.capability]) {
                        PermState.Granted -> log.info("Capability", "${a.capability} is forced to granted")
                        PermState.Denied -> {
                            log.warn("Capability", "${a.capability} denied")
                            notice = "${capabilityName(a.capability)} is off for ${doc.name}. Turn it on in Settings."
                        }
                        else -> if (a.capability !in answered) prompt = PermissionPrompt(a.capability, reason)
                    }
                }
                is PpmAction.Fetch -> {
                    val src = doc.dataSources.firstOrNull { it.name == a.source }
                    if (src == null) {
                        log.warn("Data", "fetch of unknown data source ${a.source}")
                        continue
                    }
                    log.info("Data", "fetch ${src.name}: ${src.rows.size} sample rows (preview does not call the network)")
                    run(a.onSuccess, item)
                }
                is PpmAction.Unsupported -> Unit
            }
        }
    }
}
