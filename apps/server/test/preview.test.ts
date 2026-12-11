import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { buildApp } from "../src/app";
import { login, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let port: number;
beforeAll(async () => {
  t = await setup();
  await t.app.listen({ port: 0, host: "127.0.0.1" });
  port = (t.app.server.address() as { port: number }).port;
});
afterAll(async () => {
  await t.close();
});

type Msg = { type: string; rev: number; doc: { name: string } };
const connect = (code: string) =>
  new Promise<{ ws: WebSocket; msgs: Msg[]; closed: Promise<number> }>((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/preview/ws?code=${code}`);
    const msgs: Msg[] = [];
    const closed = new Promise<number>((r) => ws.on("close", (c) => r(c)));
    ws.on("message", (d) => msgs.push(JSON.parse(String(d))));
    ws.on("open", () => resolve({ ws, msgs, closed }));
    ws.on("error", () => resolve({ ws, msgs, closed }));
  });
const until = async (f: () => boolean) => {
  for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 50));
};

describe("preview relay", () => {
  it("two clients get a snapshot and then broadcast patches", async () => {
    const cookie = await login(t.app, "p@x.com");
    const { id } = (
      await t.app.inject({ method: "POST", url: "/v1/projects", headers: { cookie }, payload: {} })
    ).json();
    const s = await t.app.inject({
      method: "POST",
      url: "/v1/preview/sessions",
      headers: { cookie },
      payload: { projectId: id },
    });
    expect(s.statusCode).toBe(201);
    const { code, wsUrl } = s.json();
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    expect(wsUrl).toContain(code);
    const a = await connect(code);
    const b = await connect(code);
    await until(() => a.msgs.length > 0 && b.msgs.length > 0);
    expect(a.msgs[0]?.type).toBe("snapshot");
    expect(b.msgs[0]?.doc.name).toBe("Fitly");

    await t.app.inject({
      method: "PATCH",
      url: `/v1/projects/${id}`,
      headers: { cookie },
      payload: { baseRev: 1, ops: [{ op: "replace", path: "/name", value: "Renamed" }] },
    });
    await until(() => a.msgs.length > 1 && b.msgs.length > 1);
    for (const c of [a, b]) {
      expect(c.msgs[1]).toMatchObject({ type: "patch", rev: 2 });
      expect(c.msgs[1]?.doc.name).toBe("Renamed");
    }
    a.ws.close();
    b.ws.close();
  });
  it("rejects bad and expired codes", async () => {
    const bad = await connect("ZZZZZZ");
    expect(await bad.closed).toBe(4003);
    const cookie = await login(t.app, "q@x.com");
    const { id } = (
      await t.app.inject({ method: "POST", url: "/v1/projects", headers: { cookie }, payload: {} })
    ).json();
    const { code } = (
      await t.app.inject({
        method: "POST",
        url: "/v1/preview/sessions",
        headers: { cookie },
        payload: { projectId: id },
      })
    ).json();
    expect(await t.redis.ttl(`preview:${code}`)).toBeLessThanOrEqual(600);
    await t.redis.del(`preview:${code}`); // simulate expiry
    expect(await (await connect(code)).closed).toBe(4003);
  });
  it("requires auth and ownership to create sessions", async () => {
    expect(
      (
        await t.app.inject({
          method: "POST",
          url: "/v1/preview/sessions",
          payload: { projectId: "00000000-0000-4000-8000-000000000000" },
        })
      ).statusCode,
    ).toBe(401);
    const cookie = await login(t.app, "r@x.com");
    expect(
      (
        await t.app.inject({
          method: "POST",
          url: "/v1/preview/sessions",
          headers: { cookie },
          payload: { projectId: "00000000-0000-4000-8000-000000000000" },
        })
      ).statusCode,
    ).toBe(404);
  });

  it("returns a pairing link the companion app can parse", async () => {
    const cookie = await login(t.app, "pair@x.com");
    const { id } = (
      await t.app.inject({ method: "POST", url: "/v1/projects", headers: { cookie }, payload: {} })
    ).json();
    const make = async (app: typeof t.app) =>
      (
        await app.inject({
          method: "POST",
          url: "/v1/preview/sessions",
          headers: { cookie },
          payload: { projectId: id },
        })
      ).json();
    const dflt = await make(t.app);
    expect(dflt.pairUrl).toBe(
      `pocketloom://pair?s=${encodeURIComponent("http://localhost:0")}&c=${dflt.code}`,
    );

    // A phone needs a reachable address: PUBLIC_API_URL overrides it, and a trailing slash is dropped.
    const lan = await buildApp({
      env: { ...t.env, PUBLIC_API_URL: "http://192.168.1.20:8082/" },
      db: t.db,
      redis: t.redis,
    });
    try {
      const r = await make(lan);
      expect(r.pairUrl).toBe(`pocketloom://pair?s=http%3A%2F%2F192.168.1.20%3A8082&c=${r.code}`);
    } finally {
      await lan.close();
    }
  });
});
