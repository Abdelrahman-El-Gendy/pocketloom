package dev.pocketloom.companion

/** How a capability is named in the permission prompt (08) and the Permission states screen (11). Copy comes from the design. */
internal class CapabilityInfo(
    val id: String,
    val name: String,
    /** The iOS Info.plist key (or entitlement) the design shows next to the name. */
    val key: String,
    val iosTitle: (app: String) -> String,
    val androidTitle: (app: String) -> String,
)

private val KNOWN =
    listOf(
        CapabilityInfo(
            "camera",
            "Camera",
            "NSCameraUsageDescription",
            { "“$it” Would Like to Access the Camera" },
            { "Allow $it to take pictures and record video?" },
        ),
        CapabilityInfo(
            "location",
            "Location · when in use",
            "NSLocationWhenInUseUsageDescription",
            { "Allow “$it” to use your location?" },
            { "Allow $it to access this device's location?" },
        ),
        CapabilityInfo(
            "push",
            "Push notifications",
            "aps-environment",
            { "“$it” Would Like to Send You Notifications" },
            { "Allow $it to send you notifications?" },
        ),
    ).associateBy { it.id }

internal fun capabilityInfo(id: String): CapabilityInfo =
    KNOWN[id] ?: id.replaceFirstChar { it.uppercase() }.let { pretty ->
        CapabilityInfo(id, pretty, id, { "“$it” Would Like to Access $pretty" }, { "Allow $it to access $pretty?" })
    }

/** The short name used in sentences, for example "Location". */
internal fun capabilityName(id: String): String = capabilityInfo(id).name.substringBefore(" ·")
