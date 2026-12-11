package dev.pocketloom.companion

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import dev.pocketloom.companion.resources.Res
import dev.pocketloom.companion.resources.cormorant_garamond_regular
import dev.pocketloom.companion.resources.cormorant_garamond_semibold
import dev.pocketloom.companion.resources.jetbrains_mono_medium
import dev.pocketloom.companion.resources.jetbrains_mono_regular
import dev.pocketloom.companion.resources.lora_italic
import dev.pocketloom.companion.resources.lora_regular
import dev.pocketloom.companion.resources.lora_semibold
import org.jetbrains.compose.resources.Font

/**
 * Layer A: the Pocketloom chrome palette of the handset app (the design's `[data-pl="light|dark"]` variables).
 * This file is the only place that holds chrome colour literals. Layer B (the user's project theme) never comes from here.
 */
@Immutable
internal class PlPalette(
    val dark: Boolean,
    val bg: Color,
    val sf: Color,
    val tx: Color,
    val mut: Color,
    val dv: Color,
    val ac: Color,
    val act: Color,
    val tint: Color,
    val tint2: Color,
    val tag: Color,
    val tagfg: Color,
    val err: Color,
    val scrim: Color,
    val osf: Color,
    val hov: Color,
    val thr: Color,
)

internal val LightPalette =
    PlPalette(
        dark = false,
        bg = Color(0xFFF7F7F9),
        sf = Color(0xFFEEEEF2),
        tx = Color(0xFF1C1C24),
        mut = Color(0xFF55556A),
        dv = Color(0xFF1C1C24).copy(alpha = 0.14f),
        ac = Color(0xFF4F46E5),
        act = Color(0xFF4338CA),
        tint = Color(0xFF4F46E5).copy(alpha = 0.08f),
        tint2 = Color(0xFF4F46E5).copy(alpha = 0.16f),
        tag = Color(0xFFE0E3FF),
        tagfg = Color(0xFF312E81),
        err = Color(0xFFB91C1C),
        scrim = Color(0xFF1C1C24).copy(alpha = 0.45f),
        osf = Color(0xFFFCFCFD),
        hov = Color(0xFF1C1C24).copy(alpha = 0.05f),
        thr = Color(0xFFD97706),
    )

internal val DarkPalette =
    PlPalette(
        dark = true,
        bg = Color(0xFF18181C),
        sf = Color(0xFF1F1F25),
        tx = Color(0xFFEDEDF2),
        mut = Color(0xFFB4B4C0),
        dv = Color(0xFFEDEDF2).copy(alpha = 0.14f),
        ac = Color(0xFFA3A9FB),
        act = Color(0xFFC6CBFF),
        tint = Color(0xFF818CF8).copy(alpha = 0.14f),
        tint2 = Color(0xFF818CF8).copy(alpha = 0.24f),
        tag = Color(0xFF818CF8).copy(alpha = 0.18f),
        tagfg = Color(0xFFC6CBFF),
        err = Color(0xFFF87171),
        scrim = Color(0xFF000000).copy(alpha = 0.6f),
        osf = Color(0xFF26262D),
        hov = Color(0xFFEDEDF2).copy(alpha = 0.06f),
        thr = Color(0xFFFBBF24),
    )

/** Camera viewfinder and OS-prompt colours: they sit on a camera feed or imitate the OS, so they are not theme colours. */
internal object PlOverlay {
    val viewfinder = Color(0xFF1D1C1B)
    val amber = Color(0xFFF59E0B)
    val viewfinderHatch = Color.White.copy(alpha = 0.06f)
    val onViewfinder = Color.White
    val viewfinderCaption = Color.White.copy(alpha = 0.65f)
    val iosPromptScrim = Color.Black.copy(alpha = 0.35f)
    val androidPromptScrim = Color.Black.copy(alpha = 0.4f)
    val shadow = Color.Black.copy(alpha = 0.18f)
}

/** Settings > Appearance. */
internal enum class Appearance(
    val label: String,
) {
    System("System"),
    Light("Light"),
    Dark("Dark"),
}

internal fun resolveDark(
    appearance: Appearance,
    systemDark: Boolean,
): Boolean =
    when (appearance) {
        Appearance.System -> systemDark
        Appearance.Light -> false
        Appearance.Dark -> true
    }

/** Type styles from the design: Cormorant Garamond for titles and buttons, Lora for text, JetBrains Mono for codes and logs. */
@Immutable
internal class PlType(
    val display: FontFamily,
    val body: FontFamily,
    val mono: FontFamily,
) {
    private fun serif(
        weight: FontWeight,
        size: Float,
        lineHeight: Float,
        tracking: TextUnit = 0.sp,
    ) = TextStyle(
        fontFamily = display,
        fontWeight = weight,
        fontSize = size.sp,
        lineHeight = (size * lineHeight).sp,
        letterSpacing = tracking,
    )

    val brand = serif(FontWeight.Normal, 46f, 1f, (-0.02).em)
    val h1 = serif(FontWeight.SemiBold, 36f, 1.1f, (-0.015).em)
    val h1Compact = serif(FontWeight.SemiBold, 34f, 1.1f, (-0.015).em)
    val h2 = serif(FontWeight.SemiBold, 28f, 1.15f)
    val title24 = serif(FontWeight.SemiBold, 24f, 1.15f)
    val card20 = serif(FontWeight.SemiBold, 20f, 1.15f)
    val button = serif(FontWeight.SemiBold, 17f, 1.2f)
    val buttonSmall = serif(FontWeight.SemiBold, 16f, 1.2f)

    fun body(size: Float = 15f) = TextStyle(fontFamily = body, fontSize = size.sp, lineHeight = (size * 1.5f).sp)

    fun italic(size: Float = 15f) = body(size).copy(fontStyle = FontStyle.Italic)

    val kicker =
        TextStyle(fontFamily = body, fontSize = 10.5.sp, lineHeight = 15.sp, letterSpacing = 0.1.em)

    fun mono(
        size: Float = 11.5f,
        weight: FontWeight = FontWeight.Normal,
    ) = TextStyle(fontFamily = mono, fontSize = size.sp, lineHeight = (size * 1.5f).sp, fontWeight = weight)
}

private val LocalPalette = staticCompositionLocalOf { LightPalette }
private val LocalType = staticCompositionLocalOf<PlType> { error("PlTheme is missing") }

/** Access to the current chrome palette and type styles. */
internal object Pl {
    val c: PlPalette
        @Composable @ReadOnlyComposable
        get() = LocalPalette.current
    val t: PlType
        @Composable @ReadOnlyComposable
        get() = LocalType.current
}

@Composable
internal fun PlTheme(
    appearance: Appearance = Appearance.System,
    content: @Composable () -> Unit,
) {
    val dark = resolveDark(appearance, isSystemInDarkTheme())
    val display =
        FontFamily(
            Font(Res.font.cormorant_garamond_regular, FontWeight.Normal),
            Font(Res.font.cormorant_garamond_semibold, FontWeight.SemiBold),
        )
    val body =
        FontFamily(
            Font(Res.font.lora_regular, FontWeight.Normal),
            Font(Res.font.lora_semibold, FontWeight.SemiBold),
            Font(Res.font.lora_italic, FontWeight.Normal, FontStyle.Italic),
        )
    val mono = FontFamily(Font(Res.font.jetbrains_mono_regular, FontWeight.Normal), Font(Res.font.jetbrains_mono_medium, FontWeight.Medium))
    val type = remember(display, body, mono) { PlType(display, body, mono) }
    CompositionLocalProvider(LocalPalette provides (if (dark) DarkPalette else LightPalette), LocalType provides type, content = content)
}
