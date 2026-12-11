package dev.pocketloom.companion

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class PairingTest {
    @Test fun parsesAValidLink() {
        assertEquals(
            PairingLink("http://10.0.2.2:8082", "UZEV95"),
            parsePairingLink("pocketloom://pair?s=http%3A%2F%2F10.0.2.2%3A8082&c=UZEV95"),
        )
    }

    @Test fun normalisesCaseWhitespaceAndTrailingSlash() {
        assertEquals(
            PairingLink("https://api.example.com", "AB12CD"),
            parsePairingLink("  POCKETLOOM://pair?c=ab12cd&s=https%3A%2F%2Fapi.example.com%2F \n"),
        )
    }

    @Test fun acceptsAnUnencodedServer() {
        assertEquals(
            PairingLink("http://192.168.1.5:8082", "AAAAAA"),
            parsePairingLink("pocketloom://pair?s=http://192.168.1.5:8082&c=AAAAAA"),
        )
    }

    @Test fun rejectsOtherSchemesHostsAndShapes() {
        for (bad in listOf(
            "",
            "hello",
            "https://pair?s=http://x.com&c=AAAAAA",
            "pocketloom://open?s=http://x.com&c=AAAAAA",
            "pocketloom://pair?c=AAAAAA",
            "pocketloom://pair?s=http://x.com",
            "pocketloom://pair?s=http://x.com&c=AAAAA",
            "pocketloom://pair?s=http://x.com&c=AAAAAAA",
            "pocketloom://pair?s=http://x.com&c=AAA!AA",
        )) {
            assertNull(parsePairingLink(bad), bad)
        }
    }

    @Test fun rejectsNonHttpServers() {
        for (s in listOf(
            "javascript%3Aalert(1)",
            "file%3A%2F%2F%2Fetc%2Fpasswd",
            "ws%3A%2F%2Fx.com",
            "http%3A%2F%2F",
            "http%3A%2F%2Fa b.com",
        )) {
            assertNull(parsePairingLink("pocketloom://pair?s=$s&c=AAAAAA"), s)
        }
    }

    @Test fun decodesPercentEscapesAndMultiByteText() {
        assertEquals("a b/c", percentDecode("a%20b%2Fc"))
        assertEquals("é", percentDecode("%C3%A9"))
        assertEquals("100%", percentDecode("100%"))
        assertEquals("%zz", percentDecode("%zz"))
    }
}
