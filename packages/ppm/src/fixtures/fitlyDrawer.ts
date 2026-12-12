import type { Project } from "../schema";
import { fitlyFlow } from "./fitlyFlow";

/** The flow fixture with a side menu (Home, Stats, Profile) instead of a bottom tab bar. */
export const fitlyDrawer: Project = (() => {
  const d: Project = structuredClone(fitlyFlow);
  d.navigation = { ...d.navigation, type: "drawer" };
  return d;
})();
