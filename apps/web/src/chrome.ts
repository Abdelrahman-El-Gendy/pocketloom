import { applyChrome, type Density, type ThemeMode } from "@pocketloom/tokens";
import { useEffect, useState } from "react";

const read = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return allowed.includes(v as T) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
};

/** Editor chrome mode and density, persisted and applied to <html> (Layer A selectors). */
export function useChrome() {
  const [mode, setMode] = useState<ThemeMode>(() =>
    read(
      "pl-mode",
      ["light", "dark"] as const,
      matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light",
    ),
  );
  const [density, setDensity] = useState<Density>(() =>
    read("pl-density", ["comfortable", "compact"] as const, "comfortable"),
  );
  useEffect(() => {
    applyChrome(document.documentElement, mode, density);
    try {
      localStorage.setItem("pl-mode", mode);
      localStorage.setItem("pl-density", density);
    } catch {
      /* storage unavailable: keep in-memory state */
    }
  }, [mode, density]);
  return {
    mode,
    density,
    toggleMode: () => setMode((m) => (m === "light" ? "dark" : "light")),
    toggleDensity: () => setDensity((d) => (d === "comfortable" ? "compact" : "comfortable")),
  };
}
