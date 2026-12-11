package dev.pocketloom.companion

import kotlin.test.Test
import kotlin.test.assertEquals

class ConsoleLogTest {
    private fun log(): ConsoleLog {
        val l = ConsoleLog(clock = { "10:00:00" })
        l.info("PPM", "loaded")
        l.warn("Layout", "touch target 40dp")
        l.error("DataSource", "timed out")
        l.info("Patch", "applied")
        return l
    }

    @Test fun allShowsNewestFirst() {
        assertEquals(listOf("applied", "timed out", "touch target 40dp", "loaded"), log().shown(LogFilter.All).map { it.message })
    }

    @Test fun warningsAndErrorsFilterByLevel() {
        val l = log()
        assertEquals(listOf("touch target 40dp"), l.shown(LogFilter.Warnings).map { it.message })
        assertEquals(listOf("timed out"), l.shown(LogFilter.Errors).map { it.message })
        assertEquals(
            "ERR",
            l
                .shown(LogFilter.Errors)
                .single()
                .level.short,
        )
    }

    @Test fun clearEmptiesEveryFilter() {
        val l = log()
        l.clear()
        assertEquals(0, l.size)
        LogFilter.entries.forEach { assertEquals(emptyList(), l.shown(it)) }
    }

    @Test fun capacityDropsTheOldestEntries() {
        val l = ConsoleLog(clock = { "t" }, capacity = 3)
        (1..5).forEach { l.info("s", "m$it") }
        assertEquals(listOf("m5", "m4", "m3"), l.shown(LogFilter.All).map { it.message })
    }

    @Test fun formatsTimeOfDay() {
        assertEquals("00:00:00", formatTimeOfDay(0))
        assertEquals("09:41:02", formatTimeOfDay(9 * 3600 + 41 * 60 + 2L))
        assertEquals("23:59:59", formatTimeOfDay(-1)) // before the epoch wraps to the previous day
    }
}
