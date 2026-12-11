import type { Capability } from "./schema";

/** What turning a capability on adds to the generated apps. One table, read by codegen, lint and the editor. */
export interface CapabilityInfo {
  id: Capability["id"];
  label: string;
  /** Android manifest permissions. */
  android: string[];
  /** iOS Info.plist usage-description key, when iOS needs one. */
  iosKey?: string;
  /** The user-facing reason is mandatory (stores reject apps that ask without one). */
  reasonRequired: boolean;
  /** Can the generated app ask for it at runtime from an "Ask for permission" action? */
  askable: boolean;
  hint: string;
}

export const CAPABILITIES: readonly CapabilityInfo[] = [
  {
    id: "camera",
    label: "Camera",
    android: ["android.permission.CAMERA"],
    iosKey: "NSCameraUsageDescription",
    reasonRequired: true,
    askable: true,
    hint: "Take photos or scan codes.",
  },
  {
    id: "location",
    label: "Location",
    android: [
      "android.permission.ACCESS_COARSE_LOCATION",
      "android.permission.ACCESS_FINE_LOCATION",
    ],
    iosKey: "NSLocationWhenInUseUsageDescription",
    reasonRequired: true,
    askable: true,
    hint: "Use the device's position while the app is open.",
  },
  {
    id: "push",
    label: "Push notifications",
    android: ["android.permission.POST_NOTIFICATIONS"],
    reasonRequired: false,
    askable: true,
    hint: "Receive remote messages. A real device also needs a push service account.",
  },
  {
    id: "notifications",
    label: "Local notifications",
    android: ["android.permission.POST_NOTIFICATIONS"],
    reasonRequired: true,
    askable: true,
    hint: "Show reminders from the app itself.",
  },
  {
    id: "biometrics",
    label: "Biometrics",
    android: [],
    iosKey: "NSFaceIDUsageDescription",
    reasonRequired: false,
    askable: false,
    hint: "Unlock with fingerprint or Face ID; asked for at the moment of use.",
  },
];

export const capabilityInfo = (id: Capability["id"]): CapabilityInfo =>
  CAPABILITIES.find((c) => c.id === id) as CapabilityInfo;
