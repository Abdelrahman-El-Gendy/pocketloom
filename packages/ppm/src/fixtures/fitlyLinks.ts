import type { Project } from "../schema";
import { fitlyGuard } from "./fitlyGuard";

/** The guard fixture with deep links on: `fitly://open/workout/3` opens a workout, `fitly://open/profile` the guarded Profile tab. */
export const fitlyLinks: Project = (() => {
  const d: Project = structuredClone(fitlyGuard);
  d.navigation.links = { scheme: "fitly", hosts: ["open"] };
  return d;
})();
