import { fitly } from "@pocketloom/ppm";
import { describe, expect, it, type Mock, vi } from "vitest";
import { HttpError, NetworkError } from "./api";
import { SyncEngine } from "./syncEngine";

const mk = (patch: Mock, retryBaseMs = 5) => {
  const states: string[] = [];
  const reload = vi.fn();
  const e = new SyncEngine({
    api: { patchProject: patch, getProject: vi.fn() },
    projectId: "p",
    rev: 1,
    setState: (s) => states.push(s),
    reload,
    debounceMs: 1,
    retryBaseMs,
    retryMaxMs: 200,
  });
  return { e, states, reload };
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("SyncEngine", () => {
  it("saves and advances rev", async () => {
    const patch = vi
      .fn()
      .mockResolvedValueOnce({ id: "p", rev: 2 })
      .mockResolvedValueOnce({ id: "p", rev: 3 });
    const { e, states } = mk(patch);
    e.push([{ op: "replace", path: "/name", value: "A" }]);
    await wait(30);
    e.push([{ op: "replace", path: "/name", value: "B" }]);
    await wait(30);
    expect(patch.mock.calls.map((c) => c[1])).toEqual([1, 2]);
    expect(states.at(-1)).toBe("saved");
  });
  it("queues offline and retries in order", async () => {
    const patch = vi
      .fn()
      .mockRejectedValueOnce(new NetworkError("x"))
      .mockResolvedValueOnce({ id: "p", rev: 2 });
    const { e, states } = mk(patch, 60);
    e.push([{ op: "replace", path: "/a", value: 1 }]);
    await wait(20);
    expect(states).toContain("offline");
    e.push([{ op: "replace", path: "/b", value: 2 }]);
    await wait(250);
    expect(patch).toHaveBeenCalledTimes(2);
    expect(patch.mock.calls[1]![2]).toEqual([
      { op: "replace", path: "/a", value: 1 },
      { op: "replace", path: "/b", value: 2 },
    ]);
    expect(states.at(-1)).toBe("saved");
  });
  it("adopts the server copy on conflict", async () => {
    const patch = vi.fn().mockRejectedValue(new HttpError(409, { rev: 7, doc: fitly }));
    const { e, states, reload } = mk(patch);
    e.push([{ op: "replace", path: "/a", value: 1 }]);
    await wait(30);
    expect(reload).toHaveBeenCalledWith(fitly);
    expect(states.at(-1)).toBe("error");
    expect(e.pending).toBe(0);
  });
});
