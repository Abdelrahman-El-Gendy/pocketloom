import type { Capability } from "@pocketloom/ppm";
import {
  type PermissionState,
  type Sim,
  setCamera,
  setLocation,
  setOnline,
  setPermission,
} from "@pocketloom/simulator";
import { useState } from "react";

/** Well-known public places to pick from. Never the user's own position. */
const PLACES: { label: string; lat: number; lng: number }[] = [
  { label: "San Francisco", lat: 37.7749, lng: -122.4194 },
  { label: "London", lat: 51.5072, lng: -0.1276 },
  { label: "Cairo", lat: 30.0444, lng: 31.2357 },
  { label: "Tokyo", lat: 35.6762, lng: 139.6503 },
];

const STATES: { value: PermissionState; label: string }[] = [
  { value: "notDetermined", label: "Not asked" },
  { value: "granted", label: "Granted" },
  { value: "denied", label: "Denied" },
];

function Coord({
  label,
  value,
  min,
  max,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (n: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const commit = () => {
    const n = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(n) && n >= min && n <= max) onCommit(n);
    else setDraft(String(value));
  };
  return (
    <label className="field">
      {label}
      <input
        className="pl-input"
        inputMode="decimal"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
      />
    </label>
  );
}

/** Pretend phone settings for the simulator: network, GPS, camera and each permission's state. */
export function DevicePanel({
  sim,
  setSim,
  capabilities,
}: {
  sim: Sim;
  setSim: (f: (s: Sim) => Sim) => void;
  capabilities: Capability[];
}) {
  const { device } = sim;
  const loc = device.location;
  return (
    <section data-testid="device-panel" aria-label="Device">
      <h2>Device</h2>
      <label className="field row">
        <input
          type="checkbox"
          checked={device.online}
          onChange={(e) => setSim((s) => setOnline(s, e.target.checked))}
        />
        Online
      </label>
      <label className="field">
        Location
        <select
          className="pl-input"
          value={
            loc
              ? (PLACES.find((p) => p.lat === loc.lat && p.lng === loc.lng)?.label ?? "custom")
              : "none"
          }
          onChange={(e) => {
            const v = e.target.value;
            const p = PLACES.find((x) => x.label === v);
            if (p) setSim((s) => setLocation(s, { lat: p.lat, lng: p.lng }));
            else if (v === "none") setSim((s) => setLocation(s, null));
          }}
        >
          {PLACES.map((p) => (
            <option key={p.label}>{p.label}</option>
          ))}
          <option value="custom" disabled>
            Custom
          </option>
          <option value="none">No GPS fix</option>
        </select>
      </label>
      {loc && (
        <div className="coords">
          <Coord
            key={`lat${loc.lat}`}
            label="Latitude"
            value={loc.lat}
            min={-90}
            max={90}
            onCommit={(lat) =>
              setSim((s) => setLocation(s, { lat, lng: s.device.location?.lng ?? 0 }))
            }
          />
          <Coord
            key={`lng${loc.lng}`}
            label="Longitude"
            value={loc.lng}
            min={-180}
            max={180}
            onCommit={(lng) =>
              setSim((s) => setLocation(s, { lat: s.device.location?.lat ?? 0, lng }))
            }
          />
        </div>
      )}
      <label className="field">
        Camera
        <select
          className="pl-input"
          aria-label="Camera"
          value={device.camera}
          onChange={(e) => setSim((s) => setCamera(s, e.target.value as "sample" | "none"))}
        >
          <option value="sample">Sample image</option>
          <option value="none">No camera</option>
        </select>
      </label>
      <h2>Permission states</h2>
      {capabilities.filter((c) => c.enabled).length === 0 ? (
        <p className="muted">
          Enable a capability on the Access tab to test its permission states.
        </p>
      ) : (
        capabilities
          .filter((c) => c.enabled)
          .map((c) => (
            <label key={c.id} className="field">
              {c.id}
              <select
                className="pl-input"
                aria-label={`Permission state of ${c.id}`}
                value={sim.permissions[c.id] ?? "notDetermined"}
                onChange={(e) =>
                  setSim((s) => setPermission(s, c.id, e.target.value as PermissionState))
                }
              >
                {STATES.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))
      )}
    </section>
  );
}
