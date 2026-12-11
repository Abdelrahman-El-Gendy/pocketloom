# 0015. Simulator device panel

Status: Accepted

**Context.** The simulator could only answer a permission dialog. To test every branch of an app the builder needs to control the pretend phone: network, GPS, camera and each permission. `docs/DESIGN.md` section 7.4 lists these.

**Decision.**

- The phone is a `Device` value inside the simulator's `Sim` (`online`, `location`, `camera`), changed by pure functions (`setOnline`, `setLocation`, `setCamera`, `setPermission`) in `packages/simulator`, with unit tests. It survives Restart and edits to the design; permissions and app state do not.
- The default position is a fixed public landmark, never the user's real location. Coordinates outside the valid range are ignored.
- Permission states can be forced to granted, denied or not asked. Denied skips the dialog, not asked asks again, and forcing a state closes a pending dialog for that capability.
- The Run view shows an offline banner and a Device section in its side column. No new dependency.

**Consequences.** Offline, location and camera are recorded and shown but not yet read by anything the user builds: reading them needs capability actions (`location.current`, `camera.capture`, a network-state source), which are Phase 2. Until then only permission states change app behaviour. A map pin picker, route playback, webcam or uploaded-image camera, test push and biometric toggles from the design are not built.
