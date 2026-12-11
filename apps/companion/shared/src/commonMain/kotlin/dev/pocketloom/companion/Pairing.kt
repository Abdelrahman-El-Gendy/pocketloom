package dev.pocketloom.companion

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/** What the editor's QR code (and the `pocketloom://pair` deep link) carries. */
public data class PairingLink(
    val server: String,
    val code: String,
)

/** Shape of a session code: 6 characters from the unambiguous alphabet the server issues (A-Z, 0-9). */
private val CODE = Regex("^[A-Z0-9]{6}$")

/**
 * Parses `pocketloom://pair?s=<http(s) server, percent-encoded>&c=<CODE>`.
 * Anything else (other schemes, missing or malformed parts, non-http servers) is rejected, so a scanned
 * code from somewhere else can never point the app at an arbitrary scheme.
 */
public fun parsePairingLink(text: String): PairingLink? {
    val raw = text.trim()
    val prefix = "pocketloom://pair?"
    if (!raw.startsWith(prefix, ignoreCase = true)) return null
    val params =
        raw
            .substring(prefix.length)
            .substringBefore('#')
            .split('&')
            .mapNotNull { p -> p.indexOf('=').takeIf { it > 0 }?.let { p.substring(0, it) to percentDecode(p.substring(it + 1)) } }
            .toMap()
    val server = params["s"]?.trim()?.trimEnd('/') ?: return null
    val code = params["c"]?.trim()?.uppercase() ?: return null
    if (!CODE.matches(code)) return null
    val lower = server.lowercase()
    if (!(lower.startsWith("http://") || lower.startsWith("https://")) || server.length < 9 || server.any { it.isWhitespace() }) return null
    return PairingLink(server, code)
}

/** Percent-decoding in common code (no java.net). Invalid escapes are left as they are. */
internal fun percentDecode(s: String): String {
    if ('%' !in s && '+' !in s) return s
    val bytes = ArrayList<Byte>()
    var i = 0
    while (i < s.length) {
        val c = s[i]
        if (c == '%' && i + 2 < s.length) {
            val v = s.substring(i + 1, i + 3).toIntOrNull(16)
            if (v != null) {
                bytes.add(v.toByte())
                i += 3
                continue
            }
        }
        if (c == '+') bytes.add(' '.code.toByte()) else bytes.addAll(c.toString().encodeToByteArray().toList())
        i++
    }
    return bytes.toByteArray().decodeToString()
}

/**
 * Hand-off point for links that arrive while the app runs (Android `onNewIntent`, iOS `openURL`).
 * The host sets [link]; `App` consumes it and clears it.
 */
public object PairingInbox {
    public var link: String? by mutableStateOf(null)
}
