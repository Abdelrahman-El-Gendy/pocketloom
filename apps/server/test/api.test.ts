import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { login, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  t = await setup();
});
afterAll(async () => {
  await t.close();
});

describe("api", () => {
  it("health", async () => {
    const r = await t.app.inject({ url: "/health" });
    expect(r.json()).toEqual({ status: "ok", redis: true });
  });
  it("requires auth", async () => {
    expect((await t.app.inject({ url: "/v1/projects" })).statusCode).toBe(401);
    expect(
      (await t.app.inject({ url: "/v1/projects", headers: { cookie: "pl_session=bad.token" } }))
        .statusCode,
    ).toBe(401);
  });
  it("magic link is single use", async () => {
    const { token } = (
      await t.app.inject({
        method: "POST",
        url: "/v1/auth/magic-link",
        payload: { email: "a@x.com" },
      })
    ).json();
    expect(
      (await t.app.inject({ method: "POST", url: "/v1/auth/verify", payload: { token } }))
        .statusCode,
    ).toBe(200);
    expect(
      (await t.app.inject({ method: "POST", url: "/v1/auth/verify", payload: { token } }))
        .statusCode,
    ).toBe(400);
  });
  it("rejects disallowed origins on mutations", async () => {
    const r = await t.app.inject({
      method: "POST",
      url: "/v1/auth/magic-link",
      headers: { origin: "http://evil.test" },
      payload: { email: "a@x.com" },
    });
    expect(r.statusCode).toBe(403);
  });

  it("lists projects with a summary the dashboard can draw", async () => {
    const c = await login(t.app, `lister-${Date.now()}@x.com`);
    await t.app.inject({
      method: "POST",
      url: "/v1/projects",
      headers: { cookie: c },
      payload: { name: "Summary App" },
    });
    const list = (await t.app.inject({ url: "/v1/projects", headers: { cookie: c } })).json()
      .projects;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: "Summary App", rev: 1, appId: "com.example.fitly" });
    expect(list[0].screens).toBeGreaterThan(0);
    expect(list[0].startScreen.root.type).toBeDefined();
    expect(list[0].doc).toBeUndefined(); // the full document is not sent
  });

  it("project CRUD + patch + conflict + validation + isolation", async () => {
    const c1 = await login(t.app, "owner@x.com");
    const c2 = await login(t.app, "other@x.com");
    const created = await t.app.inject({
      method: "POST",
      url: "/v1/projects",
      headers: { cookie: c1 },
      payload: { name: "My App" },
    });
    expect(created.statusCode).toBe(201);
    const { id, rev } = created.json();
    expect(rev).toBe(1);

    const ok = await t.app.inject({
      method: "PATCH",
      url: `/v1/projects/${id}`,
      headers: { cookie: c1 },
      payload: {
        baseRev: 1,
        ops: [{ op: "replace", path: "/screens/0/root/children/1/props/text", value: "Patched" }],
      },
    });
    expect(ok.json()).toMatchObject({ rev: 2 });
    const got = (await t.app.inject({ url: `/v1/projects/${id}`, headers: { cookie: c1 } })).json();
    expect(got.doc.screens[0].root.children[1].props.text).toBe("Patched");
    expect(got.doc.name).toBe("My App");

    const stale = await t.app.inject({
      method: "PATCH",
      url: `/v1/projects/${id}`,
      headers: { cookie: c1 },
      payload: { baseRev: 1, ops: [] },
    });
    expect(stale.statusCode).toBe(409);

    const bad = await t.app.inject({
      method: "PATCH",
      url: `/v1/projects/${id}`,
      headers: { cookie: c1 },
      payload: { baseRev: 2, ops: [{ op: "replace", path: "/appId", value: "Not Valid" }] },
    });
    expect(bad.statusCode).toBe(422);
    expect(
      (await t.app.inject({ url: `/v1/projects/${id}`, headers: { cookie: c1 } })).json().rev,
    ).toBe(2);

    expect(
      (await t.app.inject({ url: `/v1/projects/${id}`, headers: { cookie: c2 } })).statusCode,
    ).toBe(404);
    expect(
      (
        await t.app.inject({
          method: "PATCH",
          url: `/v1/projects/${id}`,
          headers: { cookie: c2 },
          payload: { baseRev: 2, ops: [] },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (await t.app.inject({ url: "/v1/projects", headers: { cookie: c2 } })).json().projects,
    ).toHaveLength(0);
    expect(
      (await t.app.inject({ url: `/v1/projects/${id}/versions`, headers: { cookie: c1 } })).json()
        .versions.length,
    ).toBeGreaterThan(0);

    expect(
      (await t.app.inject({ method: "DELETE", url: `/v1/projects/${id}`, headers: { cookie: c1 } }))
        .statusCode,
    ).toBe(204);
    expect(
      (await t.app.inject({ url: `/v1/projects/${id}`, headers: { cookie: c1 } })).statusCode,
    ).toBe(404);
  });

  it("rejects an invalid project on create", async () => {
    const c = await login(t.app, "v@x.com");
    expect(
      (
        await t.app.inject({
          method: "POST",
          url: "/v1/projects",
          headers: { cookie: c },
          payload: { doc: { nope: true } },
        })
      ).statusCode,
    ).toBe(422);
  });
});
