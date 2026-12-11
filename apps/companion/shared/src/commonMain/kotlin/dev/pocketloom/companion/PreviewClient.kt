package dev.pocketloom.companion

import io.ktor.client.HttpClient
import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.channelFlow

internal sealed interface ConnectionEvent {
    /** The socket is open; the snapshot has not arrived yet. */
    data object Opened : ConnectionEvent

    data class Message(
        val message: PreviewMessage,
    ) : ConnectionEvent

    data class Closed(
        val reason: String,
    ) : ConnectionEvent
}

internal fun previewWsUrl(
    serverUrl: String,
    code: String,
): String {
    val base = serverUrl.trim().trimEnd('/')
    val ws =
        when {
            base.startsWith("https://") -> "wss://" + base.removePrefix("https://")
            base.startsWith("http://") -> "ws://" + base.removePrefix("http://")
            base.startsWith("ws://") || base.startsWith("wss://") -> base
            else -> "ws://$base"
        }
    return "$ws/v1/preview/ws?code=${code.trim().uppercase()}"
}

internal class PreviewClient(
    private val http: HttpClient = HttpClient { install(WebSockets) },
) {
    fun connect(
        serverUrl: String,
        code: String,
    ): Flow<ConnectionEvent> =
        channelFlow {
            try {
                http.webSocket(previewWsUrl(serverUrl, code)) {
                    send(ConnectionEvent.Opened)
                    for (frame in incoming) {
                        if (frame is Frame.Text) PpmInterpreter.parseMessage(frame.readText())?.let { send(ConnectionEvent.Message(it)) }
                    }
                    val reason = closeReason.await()
                    send(ConnectionEvent.Closed(reason?.message?.ifBlank { null } ?: "Connection closed"))
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                send(ConnectionEvent.Closed(e.message ?: "Could not connect"))
            }
        }
}
