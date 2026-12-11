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
)

internal data class PpmDoc(
    val name: String,
    val startScreenId: String,
    val screens: List<PpmScreen>,
    val tokens: Map<String, String>,
) {
    fun screen(id: String): PpmScreen? = screens.firstOrNull { it.id == id }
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
        return PpmDoc(
            name = o["name"]?.jsonPrimitive?.contentOrNull ?: "Untitled",
            startScreenId = start ?: screens.firstOrNull()?.id.orEmpty(),
            screens = screens,
            tokens = tokens,
        )
    }

    private fun parseScreen(o: JsonObject) =
        PpmScreen(
            id = o.str("id"),
            name = o.str("name"),
            route = o.str("route"),
            root = parseNode(o["root"]!!.jsonObject),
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
            "navigate" -> PpmAction.Navigate(o.str("to"))
            "goBack" -> PpmAction.GoBack
            else -> PpmAction.Unsupported(t)
        }
    }

    private fun JsonObject.str(key: String) = this[key]?.jsonPrimitive?.contentOrNull.orEmpty()
}
