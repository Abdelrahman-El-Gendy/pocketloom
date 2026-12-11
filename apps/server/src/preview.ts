import { randomInt } from "node:crypto";
import type { Redis } from "ioredis";
import type { WebSocket } from "ws";

export const PREVIEW_TTL_SEC = 600;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous chars
export const newCode = () =>
  Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** Rooms of connected sockets keyed by code; fan-out across instances goes through Redis pub/sub. */
export class PreviewHub {
  private rooms = new Map<string, Set<WebSocket>>();
  private seq = 0;
  private timers = new Map<string, NodeJS.Timeout>();
  constructor(
    private redis: Redis,
    private sub: Redis,
  ) {
    sub.on("message", (channel, msg) => {
      if (channel.startsWith("preview:")) this.local(channel.slice(8), msg);
    });
  }
  async createSession(projectId: string, ownerId: string): Promise<string> {
    for (let i = 0; i < 5; i++) {
      const code = newCode();
      const ok = await this.redis.set(
        `preview:${code}`,
        JSON.stringify({ projectId, ownerId }),
        "EX",
        PREVIEW_TTL_SEC,
        "NX",
      );
      if (ok) return code;
    }
    throw new Error("Could not allocate a preview code");
  }
  async lookup(code: string): Promise<{ projectId: string; ownerId: string } | null> {
    const v = await this.redis.get(`preview:${code}`);
    return v ? (JSON.parse(v) as { projectId: string; ownerId: string }) : null;
  }
  async join(code: string, ws: WebSocket) {
    let room = this.rooms.get(code);
    if (!room) {
      room = new Set();
      this.rooms.set(code, room);
      await this.sub.subscribe(`preview:${code}`);
    }
    room.add(ws);
    const ttl = await this.redis.ttl(`preview:${code}`);
    this.timers.set(
      `${code}:${this.seq++}`,
      setTimeout(() => ws.close(4001, "session expired"), Math.max(1, ttl) * 1000).unref(),
    );
    ws.on("close", () => {
      room!.delete(ws);
      if (room!.size === 0) {
        this.rooms.delete(code);
        void this.sub.unsubscribe(`preview:${code}`);
      }
    });
  }
  async publish(code: string, message: unknown) {
    await this.redis.publish(`preview:${code}`, JSON.stringify(message));
  }
  private local(code: string, msg: string) {
    for (const ws of this.rooms.get(code) ?? []) if (ws.readyState === 1) ws.send(msg);
  }
  closeAll() {
    for (const t of this.timers.values()) clearTimeout(t);
    for (const r of this.rooms.values()) for (const w of r) w.close();
  }
}
