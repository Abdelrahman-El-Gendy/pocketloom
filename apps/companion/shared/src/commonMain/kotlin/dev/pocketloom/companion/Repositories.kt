package dev.pocketloom.companion

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow

// Interfaces the screens read from. Today only the in-memory sample implementations in SampleData.kt exist:
// the companion has no account session, and the server has no comments or export-history API yet.
// A real implementation replaces the sample one without touching the screens.

internal enum class ProjectStatus(
    val label: String,
) {
    Shared("shared"),
    Exported("exported"),
    Draft("draft"),
}

internal data class ProjectSummary(
    val name: String,
    val status: ProjectStatus,
    val meta: String,
    val edited: String,
)

internal data class Workspace(
    val name: String,
    val meta: String,
    val plan: String,
)

internal data class ExportSummary(
    val name: String,
    val meta: String,
)

internal data class ProjectDetail(
    val name: String,
    val subtitle: String,
    val screens: List<String>,
    val startNote: String,
    val capabilities: List<String>,
    val exportLabel: String,
)

internal interface ProjectsRepository {
    val workspaces: List<Workspace>

    fun projects(workspace: Workspace): List<ProjectSummary>

    fun recentExports(workspace: Workspace): List<ExportSummary>

    fun detail(project: ProjectSummary): ProjectDetail
}

internal class Reply(
    val author: String,
    val time: String,
    val text: String,
)

internal class CommentThread(
    val id: Int,
    val pin: Int,
    val screen: String,
    val author: String,
    val time: String,
    val text: String,
    resolved: Boolean,
    replies: List<Reply>,
) {
    var resolved by mutableStateOf(resolved)
    val replies = mutableStateListOf<Reply>().also { it.addAll(replies) }
}

internal enum class ThreadFilter(
    val label: String,
) {
    Open("Open"),
    Resolved("Resolved"),
    Mine("Mine"),
}

internal interface ReviewRepository {
    /** The signed-in person, used for "Mine" and as the author of replies. */
    val me: String
    val threads: List<CommentThread>

    fun toggleResolved(id: Int)

    fun reply(
        id: Int,
        text: String,
    )
}

internal fun ReviewRepository.visible(filter: ThreadFilter): List<CommentThread> =
    threads.filter {
        when (filter) {
            ThreadFilter.Open -> !it.resolved
            ThreadFilter.Resolved -> it.resolved
            ThreadFilter.Mine -> it.author == me || it.text.contains("@${me.substringBefore(' ')}")
        }
    }

internal fun ReviewRepository.openCount(): Int = threads.count { !it.resolved }

internal class ExportStep(
    val label: String,
    val detail: String,
)

internal class ExportRecord(
    val version: String,
    val date: String,
    val status: String,
    val failed: Boolean,
    val retried: Boolean,
)

internal interface ExportRepository {
    val title: String
    val subtitle: String
    val steps: List<ExportStep>
    val warnings: List<String>
    val artifact: Pair<String, String>
    val history: List<ExportRecord>

    /** Emits the index of the step in progress (0 until `steps.size`), and `steps.size` once the export is done. */
    fun run(): Flow<Int>

    fun retry(version: String)
}

/** Pace of the sample export animation. */
internal const val EXPORT_STEP_MILLIS = 3000L

internal fun sampleExportFlow(steps: Int): Flow<Int> =
    flow {
        for (i in 0..steps) {
            emit(i)
            if (i < steps) delay(EXPORT_STEP_MILLIS)
        }
    }
