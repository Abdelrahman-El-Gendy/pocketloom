import type { Project } from "@pocketloom/ppm";
import { type Api, HttpError, NetworkError } from "./api";
import type { SaveState } from "./store";

export interface SyncDeps {
  api: Pick<Api, "patchProject" | "getProject">;
  projectId: string;
  rev: number;
  setState: (s: SaveState) => void;
  reload: (doc: Project) => void;
  debounceMs?: number;
  retryBaseMs?: number;
  retryMaxMs?: number;
}

/** Autosave with an in-memory offline queue: ops accumulate while offline and flush in order with backoff. */
export class SyncEngine {
  private queue: unknown[] = [];
  private rev: number;
  private flushing = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private attempts = 0;
  private stopped = false;
  constructor(private d: SyncDeps) {
    this.rev = d.rev;
  }

  push(ops: unknown[]) {
    if (ops.length === 0) return;
    this.queue.push(...ops);
    this.d.setState("unsaved");
    this.schedule(this.d.debounceMs ?? 400);
  }
  get pending() {
    return this.queue.length;
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
  }
  private schedule(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  async flush(): Promise<void> {
    if (this.flushing || this.stopped || this.queue.length === 0) return;
    this.flushing = true;
    const sending = this.queue.splice(0);
    this.d.setState("saving");
    try {
      const r = await this.d.api.patchProject(this.d.projectId, this.rev, sending);
      this.rev = r.rev;
      this.attempts = 0;
      this.d.setState(this.queue.length ? "unsaved" : "saved");
      if (this.queue.length) this.schedule(0);
    } catch (e) {
      if (e instanceof NetworkError || (e instanceof HttpError && e.status >= 500)) {
        this.queue.unshift(...sending);
        this.attempts += 1;
        this.d.setState("offline");
        this.schedule(
          Math.min(
            this.d.retryMaxMs ?? 30_000,
            (this.d.retryBaseMs ?? 1000) * 2 ** (this.attempts - 1),
          ),
        );
      } else if (e instanceof HttpError && e.status === 409) {
        // Another session changed the project: adopt the server copy (last-writer-wins is not safe for blind patches).
        const cur = e.body as { rev: number; doc: Project };
        this.queue = [];
        this.rev = cur.rev;
        this.d.reload(cur.doc);
        this.d.setState("error");
      } else {
        this.queue = [];
        this.d.setState("error");
        if (e instanceof HttpError && e.status === 422) {
          const cur = await this.d.api.getProject(this.d.projectId).catch(() => null);
          if (cur) {
            this.rev = cur.rev;
            this.d.reload(cur.doc);
            this.d.setState("error");
          }
        }
      }
    } finally {
      this.flushing = false;
    }
  }
}
