package dev.pocketloom.companion

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

internal sealed interface PpmAction {
    data class Navigate(
        val toScreenId: String,
        /** Route parameter values as expressions. */
        val args: Map<String, String> = emptyMap(),
    ) : PpmAction

    data class SetState(
        val variable: String,
        val value: String,
    ) : PpmAction

    data class RequestPermission(
        val capability: String,
    ) : PpmAction

    /** Calls a REST data source. Preview never touches the network: the source answers with its sample rows. */
    data class Fetch(
        val source: String,
        val onSuccess: List<PpmAction>,
        val onError: List<PpmAction>,
        /** Key of a Form whose fields are sent as the request body (not sent in preview). */
        val form: String = "",
    ) : PpmAction

    data object GoBack : PpmAction

    data class Unsupported(
        val type: String,
    ) : PpmAction
}

internal data class PpmNode(
    val id: String,
    val type: String,
    val name: String,
    val props: Map<String, JsonPrimitive>,
    val events: Map<String, List<PpmAction>>,
    val children: List<PpmNode>,
) {
    fun string(
        key: String,
        default: String = "",
    ): String = props[key]?.contentOrNull ?: default

    fun number(
        key: String,
        default: Double = 0.0,
    ): Double = props[key]?.doubleOrNull ?: default

    fun bool(
        key: String,
        default: Boolean = false,
    ): Boolean = props[key]?.booleanOrNull ?: default
}

internal data class PpmScreen(
    val id: String,
    val name: String,
    val route: String,
    val root: PpmNode,
    /** `modal` opens as a sheet over the screen beneath it; anything else fills the window. */
    val presentation: String = "push",
    /** Checked on arrival only; null means anyone may enter. */
    val guard: PpmGuard? = null,
)

/** While [`when`] is false, arriving at the screen goes to [redirectTo] instead. */
internal data class PpmGuard(
    val `when`: String,
    val redirectTo: String,
)

internal data class PpmVar(
    val name: String,
    val type: String,
    val initial: Any,
)

/** A mock-data table: each row maps field name to a String, Double or Boolean. */
internal data class PpmCollection(
    val name: String,
    val rows: List<Map<String, Any>>,
)

internal data class PpmTab(
    val screenId: String,
    val label: String,
    val icon: String = "",
)

internal data class PpmDoc(
    val name: String,
    val startScreenId: String,
    val screens: List<PpmScreen>,
    val tokens: Map<String, String>,
    val state: List<PpmVar> = emptyList(),
    val tabs: List<PpmTab> = emptyList(),
    /** `stack`, `tabs` or `drawer`. Tabs and drawer both list their destinations in [tabs]. */
    val navigation: String = "stack",
    /** Enabled capabilities and their user-facing reasons. */
    val capabilities: Map<String, String> = emptyMap(),
    val collections: List<PpmCollection> = emptyList(),
    /** REST data sources, as their sample rows; a `List` reads them like collections. */
    val dataSources: List<PpmCollection> = emptyList(),
) {
    /** The forms in the document; computed once per document. */
    val formDefs: List<FormDef> by lazy { formsOf(this) }

    fun screen(id: String): PpmScreen? = screens.firstOrNull { it.id == id }

    /** Theme scale tokens, clamped to the same ranges as the editor (`resolveTheme` in `@pocketloom/ppm`). */
    val spacing: Double get() = scaleToken("spacing", 0.5, 2.0, 1.0)
    val textScale: Double get() = scaleToken("textScale", 0.8, 1.4, 1.0)
    val elevation: Double get() = scaleToken("elevation", 0.0, 12.0, 0.0)
    val fontFamily: String get() = tokens["fontFamily"]?.takeIf { it == "serif" || it == "mono" } ?: "system"

    private fun scaleToken(
        key: String,
        min: Double,
        max: Double,
        default: Double,
    ): Double = tokens[key]?.toDoubleOrNull()?.takeIf { it.isFinite() }?.coerceIn(min, max) ?: default

    fun collection(name: String): PpmCollection? =
        collections.firstOrNull { it.name == name } ?: dataSources.firstOrNull { it.name == name }
}

internal sealed interface PreviewMessage {
    val rev: Int
    val doc: PpmDoc

    data class Snapshot(
        override val rev: Int,
        override val doc: PpmDoc,
    ) : PreviewMessage

    data class Patch(
        override val rev: Int,
        override val doc: PpmDoc,
    ) : PreviewMessage
}

/** Interprets Pocketloom Project Model JSON. Unknown node types and props are ignored, never fatal. */
internal object PpmInterpreter {
    private val json =
        Json {
            ignoreUnknownKeys = true
            isLenient = true
        }

    fun parseMessage(text: String): PreviewMessage? =
        runCatching {
            val o = json.parseToJsonElement(text).jsonObject
            val rev = o["rev"]?.jsonPrimitive?.doubleOrNull?.toInt() ?: 0
            val doc = parseDoc(o["doc"]?.jsonObject ?: return null)
            when (o["type"]?.jsonPrimitive?.contentOrNull) {
                "snapshot" -> PreviewMessage.Snapshot(rev, doc)
                "patch" -> PreviewMessage.Patch(rev, doc)
                else -> null
            }
        }.getOrNull()

    fun parseDoc(o: JsonObject): PpmDoc {
        val screens = (o["screens"] as? JsonArray).orEmpty().map { parseScreen(it.jsonObject) }
        val start =
            o["navigation"]
                ?.jsonObject
                ?.get("startScreen")
                ?.jsonPrimitive
                ?.contentOrNull
        val tokens =
            o["theme"]
                ?.jsonObject
                ?.get("tokens")
                ?.jsonObject
                ?.mapValues { it.value.jsonPrimitive.content }
                .orEmpty()
        val nav = o["navigation"]?.jsonObject
        val navType = nav?.get("type")?.jsonPrimitive?.contentOrNull ?: "stack"
        val tabs =
            if (navType == "tabs" || navType == "drawer") {
                (nav?.get("tabs") as? JsonArray).orEmpty().map {
                    val t = it.jsonObject
                    val id = t.str("screenId")
                    PpmTab(id, t.str("label").ifEmpty { screens.firstOrNull { s -> s.id == id }?.name.orEmpty() }, t.str("icon"))
                }
            } else {
                emptyList()
            }
        val state =
            (o["state"] as? JsonArray).orEmpty().map {
                val v = it.jsonObject
                val type = v.str("type")
                val raw = v["initial"] as? JsonPrimitive
                val initial: Any =
                    when (type) {
                        "number" -> raw?.doubleOrNull ?: 0.0
                        "boolean" -> raw?.booleanOrNull ?: false
                        else -> raw?.contentOrNull?.takeIf { raw.isString } ?: ""
                    }
                PpmVar(v.str("name"), type, initial)
            }
        val caps =
            (o["capabilities"] as? JsonArray)
                .orEmpty()
                .map { it.jsonObject }
                .filter {
                    it["enabled"]?.jsonPrimitive?.booleanOrNull == true
                }.associate { it.str("id") to it.str("reason") }
        return PpmDoc(
            collections = parseCollections(o, "collections", "rows"),
            dataSources = parseCollections(o, "dataSources", "sample"),
            name = o["name"]?.jsonPrimitive?.contentOrNull ?: "Untitled",
            startScreenId = start ?: screens.firstOrNull()?.id.orEmpty(),
            screens = screens,
            tokens = tokens,
            state = state,
            tabs = tabs,
            navigation = navType,
            capabilities = caps,
        )
    }

    /** Rows keep exactly the declared fields, each coerced to its type (a missing or wrong value becomes the type's zero). */
    private fun parseCollections(
        o: JsonObject,
        key: String,
        rowsKey: String,
    ): List<PpmCollection> =
        (o[key] as? JsonArray).orEmpty().map {
            val c = it.jsonObject
            val fields = (c["fields"] as? JsonArray).orEmpty().map { f -> f.jsonObject.str("name") to f.jsonObject.str("type") }
            val rows =
                (c[rowsKey] as? JsonArray).orEmpty().map { r ->
                    val row = r.jsonObject
                    fields.associate { (name, type) ->
                        val raw = row[name] as? JsonPrimitive
                        name to
                            when (type) {
                                "number" -> raw?.doubleOrNull ?: 0.0
                                "boolean" -> raw?.booleanOrNull ?: false
                                else -> raw?.contentOrNull?.takeIf { raw.isString } ?: ""
                            }
                    }
                }
            PpmCollection(c.str("name"), rows)
        }

    private fun parseScreen(o: JsonObject) =
        PpmScreen(
            id = o.str("id"),
            name = o.str("name"),
            route = o.str("route"),
            presentation = o["presentation"]?.jsonPrimitive?.contentOrNull ?: "push",
            root = parseNode(o["root"]!!.jsonObject),
            guard =
                (o["guard"] as? JsonObject)?.let { g ->
                    val w = g["when"]?.jsonPrimitive?.contentOrNull
                    val r = g["redirectTo"]?.jsonPrimitive?.contentOrNull
                    if (w != null && r != null) PpmGuard(w, r) else null
                },
        )

    private fun parseNode(o: JsonObject): PpmNode =
        PpmNode(
            id = o.str("id"),
            type = o.str("type"),
            name = o.str("name"),
            props =
                o["props"]
                    ?.jsonObject
                    ?.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.let { k to it } }
                    ?.toMap()
                    .orEmpty(),
            events = o["events"]?.jsonObject?.mapValues { (_, v) -> v.jsonArray.map(::parseAction) }.orEmpty(),
            children = (o["children"] as? JsonArray).orEmpty().map { parseNode(it.jsonObject) },
        )

    private fun parseAction(e: JsonElement): PpmAction {
        val o = e.jsonObject
        return when (val t = o.str("type")) {
            "navigate" ->
                PpmAction.Navigate(
                    o.str("to"),
                    (o["args"] as? JsonObject)?.mapValues { it.value.jsonPrimitive.content }.orEmpty(),
                )
            "goBack" -> PpmAction.GoBack
            "setState" -> PpmAction.SetState(o.str("variable"), o.str("value"))
            "requestPermission" -> PpmAction.RequestPermission(o.str("capability"))
            "fetch" ->
                PpmAction.Fetch(
                    o.str("source"),
                    (o["onSuccess"] as? JsonArray).orEmpty().map(::parseAction),
                    (o["onError"] as? JsonArray).orEmpty().map(::parseAction),
                    o.str("form"),
                )
            else -> PpmAction.Unsupported(t)
        }
    }

    private fun JsonObject.str(key: String) = this[key]?.jsonPrimitive?.contentOrNull.orEmpty()
}
