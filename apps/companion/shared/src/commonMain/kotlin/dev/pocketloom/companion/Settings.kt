package dev.pocketloom.companion

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

internal enum class Toggle(
    val label: String,
    val group: String,
    val initial: Boolean,
) {
    Shake("Shake to open developer menu", "Live preview", true),
    KeepAwake("Keep screen awake", "Live preview", true),
    StreamLogs("Stream logs to the editor", "Live preview", true),
    Haptics("Haptic tick on hot reload", "Live preview", false),
    Comments("Comments and mentions", "Notifications", true),
    ExportDone("Export finished", "Notifications", true),
}

/** In-memory only: nothing here survives a restart yet. */
internal class SettingsState {
    var appearance by mutableStateOf(Appearance.System)
    private val toggles = mutableStateMapOf<Toggle, Boolean>()

    fun isOn(t: Toggle): Boolean = toggles[t] ?: t.initial

    fun flip(t: Toggle) {
        toggles[t] = !isOn(t)
    }
}
