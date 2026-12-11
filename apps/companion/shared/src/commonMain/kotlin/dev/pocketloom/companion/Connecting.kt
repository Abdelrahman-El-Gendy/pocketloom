package dev.pocketloom.companion

internal enum class StepState { Done, Active, Pending }

internal class ConnectStep(
    val label: String,
    val detail: String,
    val state: StepState,
)

internal const val CONNECT_STEPS = 3

/**
 * How far the real connection has got: 0 session found is in progress (socket not open yet), 1 model download in
 * progress (socket open, waiting for the snapshot), 2 rendering (snapshot received), 3 everything done.
 */
internal fun connectionStep(session: Session): Int =
    when (session) {
        is Session.Connecting -> if (session.opened) 1 else 0
        is Session.Live -> if (session.ready) CONNECT_STEPS else 2
        is Session.Idle, is Session.Failed -> 0
    }

internal fun stepState(
    index: Int,
    current: Int,
): StepState =
    when {
        current > index -> StepState.Done
        current == index -> StepState.Active
        else -> StepState.Pending
    }

internal fun countNodes(node: PpmNode): Int = 1 + node.children.sumOf { countNodes(it) }

internal fun connectSteps(
    current: Int,
    editor: String,
    doc: PpmDoc?,
    style: String,
): List<ConnectStep> {
    val model = doc?.let { d -> "${d.screens.size} screens · ${d.screens.sumOf { countNodes(it.root) }} nodes" } ?: "Waiting for the editor"
    val details = listOf("$editor · Pocketloom editor", model, "Compose runtime · $style")
    val labels = listOf("Session found", "Downloading project model", "Rendering native widgets")
    return labels.indices.map { ConnectStep(labels[it], details[it], stepState(it, current)) }
}
