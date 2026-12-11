package dev.pocketloom.companion

import androidx.compose.runtime.mutableStateListOf
import kotlin.time.Clock
import kotlin.time.ExperimentalTime

internal enum class LogLevel(
    /** Shown in the console column (the design abbreviates ERROR). */
    val short: String,
) {
    Info("INFO"),
    Warn("WARN"),
    Error("ERR"),
}

internal enum class LogFilter(
    val label: String,
) {
    All("All"),
    Warnings("Warnings"),
    Errors("Errors"),
    ;

    fun accepts(level: LogLevel): Boolean =
        when (this) {
            All -> true
            Warnings -> level == LogLevel.Warn
            Errors -> level == LogLevel.Error
        }
}

internal data class LogEntry(
    val id: Long,
    val time: String,
    val level: LogLevel,
    val source: String,
    val message: String,
)

/** Local time of day as `HH:MM:SS`. */
@OptIn(ExperimentalTime::class)
internal fun wallClock(): String {
    val ms = Clock.System.now().toEpochMilliseconds()
    return formatTimeOfDay(ms / 1000 + localOffsetSeconds(ms))
}

/** `HH:MM:SS` for a number of seconds since the epoch (already shifted to the wanted time zone). */
internal fun formatTimeOfDay(epochSeconds: Long): String {
    val day = ((epochSeconds % 86_400) + 86_400) % 86_400

    fun two(n: Long) = n.toString().padStart(2, '0')
    return "${two(day / 3600)}:${two(day % 3600 / 60)}:${two(day % 60)}"
}

/**
 * What the Remote console screen shows. Real events (connection, patches, navigation, state changes, permission
 * answers, errors) are added by [AppRuntime] and the session code. Nothing is sent to the editor yet: the relay has no log channel.
 */
internal class ConsoleLog(
    private val clock: () -> String = ::wallClock,
    private val capacity: Int = 500,
) {
    val entries = mutableStateListOf<LogEntry>()
    private var nextId = 1L

    val size: Int get() = entries.size

    fun add(
        level: LogLevel,
        source: String,
        message: String,
    ) {
        entries.add(LogEntry(nextId++, clock(), level, source, message))
        while (entries.size > capacity) entries.removeAt(0)
    }

    fun info(
        source: String,
        message: String,
    ) = add(LogLevel.Info, source, message)

    fun warn(
        source: String,
        message: String,
    ) = add(LogLevel.Warn, source, message)

    fun error(
        source: String,
        message: String,
    ) = add(LogLevel.Error, source, message)

    fun clear() = entries.clear()

    /** Newest first, like the design. */
    fun shown(filter: LogFilter): List<LogEntry> = entries.filter { filter.accepts(it.level) }.asReversed()
}
