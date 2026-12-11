package dev.pocketloom.companion

private val EMAIL = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")

internal fun isValidEmail(email: String): Boolean = EMAIL.matches(email.trim())

/** The text under the field on Sign in, or null when the address is fine. */
internal fun emailError(email: String): String? =
    when {
        isValidEmail(email) -> null
        email.isBlank() -> "Enter your work email to get a sign-in link."
        else -> "That email looks incomplete. Check for typos."
    }
