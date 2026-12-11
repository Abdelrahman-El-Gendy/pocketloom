package dev.pocketloom.companion

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

internal const val TAG_THREAD: String = "comment-thread"

@Composable
internal fun ReviewScreen(state: CompanionState) {
    val c = Pl.c
    val t = Pl.t
    val repo = state.review
    var filter by remember { mutableStateOf(ThreadFilter.Open) }
    var open by remember { mutableStateOf<Int?>(null) }
    var draft by remember { mutableStateOf("") }
    val threads = repo.visible(filter)
    ScreenScroll {
        ScreenTitle("Review", Modifier.padding(top = 14.dp, bottom = 4.dp))
        PlText(
            "${state.selectedProject?.name ?: "Fitly"} · comments pinned in the editor",
            t.body(13f),
            Modifier.padding(bottom = 14.dp),
            color = c.mut,
        )
        Segmented(ThreadFilter.entries.map { it to it.label }, filter, {
            filter = it
            open = null
        }, height = 38.dp)
        threads.forEach { th ->
            val expanded = open == th.id
            Row(
                Modifier.fillMaxWidth().padding(vertical = 16.dp).testTag(TAG_THREAD),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Box(Modifier.size(26.dp).border(1.dp, c.ac, CircleShape), contentAlignment = Alignment.Center) {
                    PlText(th.pin.toString(), t.body(12f).copy(fontWeight = FontWeight.SemiBold), color = c.act)
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(Modifier.weight(1f)) {
                            PlText(th.author, t.body(12f))
                            PlText(" · ${th.screen}", t.body(12f), color = c.mut)
                        }
                        PlText(th.time, t.body(12f), color = c.mut)
                    }
                    Box(
                        Modifier.plClick(role = null) {
                            open = if (expanded) null else th.id
                            draft = ""
                        },
                    ) {
                        PlText(th.text, t.body(14.5f))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        val replyLabel =
                            when {
                                expanded -> "Hide replies"
                                th.replies.isNotEmpty() -> "${th.replies.size} ${if (th.replies.size > 1) "replies" else "reply"}"
                                else -> "Reply"
                            }
                        Box(
                            Modifier.heightIn(min = 32.dp).plClick {
                                open = if (expanded) null else th.id
                                draft = ""
                            },
                            contentAlignment = Alignment.CenterStart,
                        ) {
                            PlText(replyLabel, t.body(12.5f), color = c.mut)
                        }
                        Box(
                            Modifier.heightIn(min = 32.dp).plClick {
                                repo.toggleResolved(th.id)
                                state.showToast(if (th.resolved) "Thread resolved" else "Thread reopened")
                            },
                            contentAlignment = Alignment.CenterStart,
                        ) { PlText(if (th.resolved) "Reopen" else "Resolve", t.body(12.5f), color = c.act) }
                    }
                    if (expanded) {
                        Column(
                            Modifier.padding(start = 0.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            th.replies.forEach { r ->
                                Column {
                                    Row {
                                        PlText(r.author, t.body(12f))
                                        PlText(" · ${r.time}", t.body(12f), color = c.mut)
                                    }
                                    PlText(r.text, t.body(13.5f))
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                Box(
                                    Modifier.weight(1f),
                                ) { PlField(draft, { draft = it }, "Reply, use @ to mention", height = 42.dp, textStyle = t.body(14f)) }
                                Box(
                                    Modifier
                                        .size(42.dp)
                                        .border(1.dp, c.ac, RoundedCornerShape(4.dp))
                                        .plClick(shape = RoundedCornerShape(4.dp)) {
                                            repo.reply(th.id, draft)
                                            draft = ""
                                        },
                                    contentAlignment = Alignment.Center,
                                ) { PlIconView(PlIcon.Send, c.act, size = 16.dp, strokeWidth = 1.6f) }
                            }
                        }
                    }
                }
            }
            HairLine()
        }
        if (threads.isEmpty()) {
            PlText(
                "Nothing here. Open comments appear as your team pins them.",
                t.italic(14f),
                Modifier.fillMaxWidth().padding(vertical = 48.dp),
                color = c.mut,
                align = TextAlign.Center,
            )
        }
    }
}
