package dev.pocketloom.companion

import androidx.compose.runtime.mutableStateListOf
import kotlinx.coroutines.flow.Flow

// SAMPLE DATA. Everything in this file is copied from the design's mock data (PocketloomPhoneV2 script) and is NOT real.
//  - Projects: GET {server}/v1/projects exists but needs the web session cookie, which the companion does not have.
//  - Review: no comments model or API exists yet.
//  - Export: export is a client-side ZIP in the web editor; there is no history or pipeline API.
// Replace these classes with real implementations of the interfaces in Repositories.kt when the backends exist.

internal class SampleProjectsRepository : ProjectsRepository {
    private val fitly = Workspace("Fitly Studio", "Team · Pro · 6 members", "Team · Pro")
    private val personal = Workspace("Personal", "Free", "Free")
    override val workspaces = listOf(fitly, personal)

    private val all =
        listOf(
            ProjectSummary("Fitly", ProjectStatus.Shared, "5 screens · iOS and Android", "Edited 12 min ago by Mariam"),
            ProjectSummary("Bento Eats", ProjectStatus.Draft, "9 screens · iOS and Android", "Edited yesterday by you"),
            ProjectSummary("Harbor Stays", ProjectStatus.Exported, "7 screens · Android", "Exported Dec 4 by Omar"),
            ProjectSummary("Field Notes", ProjectStatus.Draft, "3 screens · iOS", "Edited Nov 28 by Lina"),
        )

    override fun projects(workspace: Workspace): List<ProjectSummary> = if (workspace == fitly) all else emptyList()

    override fun recentExports(workspace: Workspace): List<ExportSummary> =
        if (workspace ==
            fitly
        ) {
            listOf(ExportSummary("Fitly v12", "Dec 9 · 2.3 MB"), ExportSummary("Harbor Stays v4", "Dec 4 · 3.1 MB"))
        } else {
            emptyList()
        }

    override fun detail(project: ProjectSummary) =
        ProjectDetail(
            name = project.name,
            subtitle = "app.${project.name.lowercase().replace(' ', '.')} · iOS and Android · Compose Multiplatform",
            screens = listOf("Splash", "Login", "Home", "Workout", "Profile"),
            startNote = "Splash is the start screen.",
            capabilities = listOf("Camera", "Location · when in use", "Push notifications"),
            exportLabel = "Export v13",
        )
}

internal class SampleReviewRepository : ReviewRepository {
    override val me = "Sam Aziz"
    override val threads: List<CommentThread> =
        mutableStateListOf(
            CommentThread(
                1,
                1,
                "Home",
                "Omar Haddad",
                "2 h",
                "The Start button sits close to the card edge on the SE frame. Can we give it 16 of padding?",
                false,
                listOf(Reply("Mariam Fahmy", "1 h", "Agreed. Fixing it in the Layout tab.")),
            ),
            CommentThread(
                2,
                2,
                "Workout detail",
                "Lina Saeed",
                "Yesterday",
                "Set counts should use tabular figures so the column lines up.",
                false,
                emptyList(),
            ),
            CommentThread(
                3,
                3,
                "Profile",
                "Mariam Fahmy",
                "Yesterday",
                "@Sam does the avatar need a fallback when photo access is denied?",
                false,
                emptyList(),
            ),
            CommentThread(4, 4, "Splash", "Sam Aziz", "Tue", "Splash holds for 1.2 s. Shorten to 600 ms?", false, emptyList()),
            CommentThread(5, 5, "Login", "Omar Haddad", "Mon", "Magic link copy approved by legal.", true, emptyList()),
        )

    override fun toggleResolved(id: Int) {
        threads.firstOrNull { it.id == id }?.let { it.resolved = !it.resolved }
    }

    override fun reply(
        id: Int,
        text: String,
    ) {
        val t = text.trim()
        if (t.isNotEmpty()) threads.firstOrNull { it.id == id }?.replies?.add(Reply(me, "now", t))
    }
}

internal class SampleExportRepository : ExportRepository {
    override val title = "Exports"
    override val subtitle = "v13 · Compose Multiplatform · adaptive style"
    override val steps =
        listOf(
            ExportStep("Queued", ""),
            ExportStep("Generating code", "42 files"),
            ExportStep("Formatting", "ktlint"),
            ExportStep("Verifying build", "Android and iOS"),
        )
    override val warnings = listOf("Profile: avatar image has no accessibility label.", "Workout detail: touch target is 40dp, under 48dp.")
    override val artifact = "fitly-v13.zip" to "2.4 MB"
    override val history: MutableList<ExportRecord> =
        mutableStateListOf(
            ExportRecord("v12", "Dec 9", "Succeeded · 2.3 MB", failed = false, retried = false),
            ExportRecord("v11", "Dec 8", "Failed · build error, reported as a generator bug", failed = true, retried = false),
            ExportRecord("v10", "Dec 2", "Succeeded · 2.1 MB", failed = false, retried = false),
        )

    override fun run(): Flow<Int> = sampleExportFlow(steps.size)

    override fun retry(version: String) {
        val i = history.indexOfFirst { it.version == version }
        if (i >= 0) history[i] = ExportRecord(version, history[i].date, "Retried as v13", failed = false, retried = true)
    }
}
