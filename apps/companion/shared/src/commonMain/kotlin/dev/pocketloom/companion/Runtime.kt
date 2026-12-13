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

    /** Text typed into form fields, keyed `<form>.<field>`; a field not in here still holds its `value` prop. */
    private val formText = mutableStateMapOf<String, String>()

    /** Form fields the person has typed in (or tried to submit past): only those show their error. */
    private val touched = mutableStateMapOf<String, Boolean>()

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
    fun env(): Map<String, Any> = baseEnv() + formEnv()

    private fun baseEnv(): Map<String, Any> = vars.toMap() + current.args.mapKeys { "route.${it.key}" } + dataEnv()

    /** The text a field holds now: what was typed, else its initial `value` prop. */
    fun fieldText(
        form: String,
        field: FormField,
    ): String = formText["$form.${field.name}"] ?: field.node.string("value")

    /** `$form.<key>.<field>`, `.error` (blank until touched) and `$form.<key>.valid` for every form of the document. */
    private fun formEnv(): Map<String, Any> {
        val forms = doc.formDefs
        val raw = rawFormEnv(forms)
        val base = baseEnv() + raw
        val out = mutableMapOf<String, Any>()
        for (f in forms) {
            val st = formStatus(f, base)
            out["form.${f.key}.valid"] = st.all { it.error.isEmpty() }
            for (x in st) {
                out["form.${f.key}.${x.name}"] = x.value
                out["form.${f.key}.${x.name}.error"] = if (x.shown) x.error else ""
            }
        }
        return out
    }

    /** What a cross-field rule reads: every form's typed text, blank errors, and forms counted as valid. */
    private fun rawFormEnv(forms: List<FormDef>): Map<String, Any> {
        val out = mutableMapOf<String, Any>()
        for (f in forms) {
            out["form.${f.key}.valid"] = true
            for (x in f.fields) {
                out["form.${f.key}.${x.name}"] = fieldText(f.key, x)
                out["form.${f.key}.${x.name}.error"] = ""
            }
        }
        return out
    }

    /** One field's standing: its text, first failing validator (built-ins, then the `rule`) and whether to show it. */
    class FieldStatus(
        val name: String,
        val value: String,
        val error: String,
        val shown: Boolean,
    )

    private fun formStatus(
        form: FormDef,
        base: Map<String, Any>,
    ): List<FieldStatus> =
        form.fields.map { f ->
            val value = fieldText(form.key, f)
            var error = validateValue(f.node.props, value).orEmpty()
            val rule = f.node.string("rule").trim()
            if (error.isEmpty() && rule.isNotEmpty() && Expr.evaluate(rule, base) == false) {
                error =
                    f.node
                        .string("ruleMessage")
                        .trim()
                        .ifEmpty { "Does not meet the rule" }
            }
            FieldStatus(f.name, value, error, touched["${form.key}.${f.name}"] == true)
        }

    private fun formDef(key: String): FormDef? = doc.formDefs.firstOrNull { it.key == key }

    /** Whether every field of form [key] passes, ignoring whether it was touched. */
    fun formValid(key: String): Boolean {
        val forms = doc.formDefs
        val f = forms.firstOrNull { it.key == key } ?: return false
        return formStatus(f, baseEnv() + rawFormEnv(forms)).all { it.error.isEmpty() }
    }

    /** The error to show under [field] of form [form]: blank until the person has typed in it. */
    fun fieldError(
        form: String,
        field: FormField,
    ): String {
        val f = formDef(form) ?: return ""
        val forms = doc.formDefs
        return formStatus(f, baseEnv() + rawFormEnv(forms))
            .firstOrNull { it.name == field.name }
            ?.takeIf { it.shown }
            ?.error
            .orEmpty()
    }

    private fun isSecret(field: FormField?) = field?.node?.string("keyboard") == "password"

    /** Types into a form field: stores the text and marks it touched. Passwords are never logged. */
    fun setField(
        form: String,
        field: FormField,
        text: String,
    ) {
        if (prompt != null) return
        formText["$form.${field.name}"] = text
        touched["$form.${field.name}"] = true
        log.info("Form", "$form.${field.name} = ${if (isSecret(field)) "•••" else Expr.show(text)}")
    }

    /** Submits form [key]: while any field is invalid nothing runs and every error shows; else its `onSubmit` runs. */
    fun submit(key: String) {
        if (prompt != null) return
        val f = formDef(key) ?: return
        if (!formValid(key)) {
            f.fields.forEach { touched["$key.${it.name}"] = true }
            log.warn("Form", "$key: not submitted, a field is invalid")
            return
        }
        log.info("Form", "$key: submitted")
        run(f.node.events["onSubmit"])
    }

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
        formText.clear()
        touched.clear()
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
                    val body =
                        formDef(a.form)
                            ?.let { f ->
                                f.fields.joinToString(prefix = " body {", postfix = "}") {
                                    "${it.name}: ${if (isSecret(it)) "•••" else "\"" + fieldText(f.key, it) + "\""}"
                                }
                            }.orEmpty()
                    log.info("Data", "fetch ${src.name}$body: ${src.rows.size} sample rows (preview does not call the network)")
                    run(a.onSuccess, item)
                }
                is PpmAction.Unsupported -> Unit
            }
        }
    }
}
