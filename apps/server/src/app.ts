import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import websocket from "@fastify/websocket";
import { fitly, migrate, Project } from "@pocketloom/ppm";
import { and, desc, eq, sql } from "drizzle-orm";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import type { Redis } from "ioredis";
import { z } from "zod";
import { newToken, sha256, signSession, verifySession } from "./auth";
import { type Db, schema } from "./db/client";
import type { Env } from "./env";
import { applyPatch, PatchError, type PatchOp } from "./jsonpatch";
import { PreviewHub } from "./preview";

const { users, magicLinks, projects, projectVersions } = schema;
const COOKIE = "pl_session";
const PatchBody = z.object({
  baseRev: z.number().int().positive(),
  ops: z
    .array(
      z.object({
        op: z.enum(["add", "remove", "replace"]),
        path: z.string(),
        value: z.unknown().optional(),
      }),
    )
    .max(500),
});

export interface Deps {
  env: Env;
  db: Db;
  redis: Redis;
}

export async function buildApp({ env, db, redis }: Deps) {
  const app = Fastify({
    logger:
      env.NODE_ENV === "test"
        ? false
        : { level: "info", redact: ["req.headers.cookie", "req.headers.authorization"] },
    bodyLimit: 4 * 1024 * 1024,
  });
  const origins = env.CORS_ORIGINS.split(",").map((s) => s.trim());
  await app.register(cors, {
    origin: origins,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE"],
  });
  await app.register(cookie);
  await app.register(rateLimit, {
    global: true,
    max: 300 * env.RATE_LIMIT_SCALE,
    timeWindow: "1 minute",
  });
  await app.register(swagger, { openapi: { info: { title: "Pocketloom API", version: "0.1.0" } } });
  await app.register(websocket);

  const sub = redis.duplicate();
  const hub = new PreviewHub(redis, sub);
  app.addHook("onClose", async () => {
    hub.closeAll();
    sub.disconnect();
  });

  // CSRF defence: session cookie is SameSite=Lax and mutating calls must come from an allowed Origin.
  app.addHook("onRequest", async (req, reply) => {
    if (["POST", "PATCH", "DELETE", "PUT"].includes(req.method)) {
      const o = req.headers.origin;
      if (o && !origins.includes(o)) return reply.code(403).send({ error: "origin_not_allowed" });
    }
  });

  const userId = (req: FastifyRequest) => verifySession(req.cookies[COOKIE], env.SESSION_SECRET);
  const requireUser = async (req: FastifyRequest, reply: FastifyReply): Promise<string | null> => {
    const u = userId(req);
    if (!u) {
      await reply.code(401).send({ error: "unauthenticated" });
      return null;
    }
    return u;
  };
  const uuid = z.string().uuid();

  app.get("/health", { schema: { tags: ["system"] } }, async () => {
    await db.execute(sql`select 1`);
    return { status: "ok", redis: (await redis.ping()) === "PONG" };
  });

  // ---- auth ----
  app.post(
    "/v1/auth/magic-link",
    {
      config: { rateLimit: { max: 10 * env.RATE_LIMIT_SCALE, timeWindow: "1 minute" } },
      schema: { tags: ["auth"] },
    },
    async (req, reply) => {
      const body = z.object({ email: z.string().email().max(254) }).safeParse(req.body);
      if (!body.success) return reply.code(400).send({ error: "invalid_email" });
      const email = body.data.email.toLowerCase();
      const token = newToken();
      await db
        .insert(magicLinks)
        .values({ tokenHash: sha256(token), email, expiresAt: new Date(Date.now() + 15 * 60_000) });
      const link = `${origins[0]}/auth/verify?token=${token}`;
      req.log.info({ email, link }, "magic link (dev mode: delivered via log)");
      return env.DEV_RETURN_MAGIC_LINK === "true"
        ? { ok: true, devLink: link, token }
        : { ok: true };
    },
  );

  app.post(
    "/v1/auth/verify",
    {
      config: { rateLimit: { max: 20 * env.RATE_LIMIT_SCALE, timeWindow: "1 minute" } },
      schema: { tags: ["auth"] },
    },
    async (req, reply) => {
      const body = z.object({ token: z.string().min(10).max(200) }).safeParse(req.body);
      if (!body.success) return reply.code(400).send({ error: "invalid_token" });
      const [row] = await db
        .update(magicLinks)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(magicLinks.tokenHash, sha256(body.data.token)),
            sql`${magicLinks.usedAt} is null`,
            sql`${magicLinks.expiresAt} > now()`,
          ),
        )
        .returning();
      if (!row) return reply.code(400).send({ error: "invalid_or_expired" });
      await db.insert(users).values({ email: row.email }).onConflictDoNothing();
      const [user] = await db.select().from(users).where(eq(users.email, row.email));
      reply.setCookie(COOKIE, signSession(user!.id, env.SESSION_SECRET), {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 14,
      });
      return { ok: true, user: { id: user!.id, email: user!.email } };
    },
  );

  app.get("/v1/auth/me", { schema: { tags: ["auth"] } }, async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return;
    const [user] = await db.select().from(users).where(eq(users.id, u));
    return user
      ? { id: user.id, email: user.email }
      : reply.code(401).send({ error: "unauthenticated" });
  });
  app.post("/v1/auth/logout", { schema: { tags: ["auth"] } }, async (_req, reply) => {
    reply.clearCookie(COOKIE, { path: "/" });
    return { ok: true };
  });

  // ---- projects ----
  app.get("/v1/projects", { schema: { tags: ["projects"] } }, async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return;
    const rows = await db
      .select({
        id: projects.id,
        name: projects.name,
        rev: projects.rev,
        updatedAt: projects.updatedAt,
        doc: projects.doc,
      })
      .from(projects)
      .where(eq(projects.ownerId, u))
      .orderBy(desc(projects.updatedAt));
    // Summary for the dashboard cards: enough to draw a thumbnail without a request per project.
    return {
      projects: rows.map(({ doc, ...r }) => {
        const d = doc as Project;
        const start = d.screens.find((x) => x.id === d.navigation.startScreen) ?? d.screens[0];
        return {
          ...r,
          appId: d.appId,
          screens: d.screens.length,
          theme: d.theme,
          state: d.state,
          ...(start ? { startScreen: start } : {}),
        };
      }),
    };
  });

  app.post("/v1/projects", { schema: { tags: ["projects"] } }, async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return;
    const body = z
      .object({ name: z.string().min(1).max(100).optional(), doc: z.unknown().optional() })
      .safeParse(req.body ?? {});
    if (!body.success) return reply.code(400).send({ error: "invalid_body" });
    let doc: Project;
    try {
      doc = migrate(body.data.doc ?? fitly);
    } catch (e) {
      return reply.code(422).send({ error: "invalid_project", detail: String(e) });
    }
    if (body.data.name) doc = { ...doc, name: body.data.name };
    const [p] = await db.insert(projects).values({ ownerId: u, name: doc.name, doc }).returning();
    await db.insert(projectVersions).values({ projectId: p!.id, rev: 1, doc });
    return reply.code(201).send({ id: p!.id, rev: 1, doc });
  });

  const owned = async (id: string, u: string) =>
    (
      await db
        .select()
        .from(projects)
        .where(and(eq(projects.id, id), eq(projects.ownerId, u)))
    )[0];

  app.get("/v1/projects/:id", { schema: { tags: ["projects"] } }, async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return;
    const id = uuid.safeParse((req.params as { id: string }).id);
    if (!id.success) return reply.code(404).send({ error: "not_found" });
    const p = await owned(id.data, u);
    return p ? { id: p.id, rev: p.rev, doc: p.doc } : reply.code(404).send({ error: "not_found" });
  });

  app.patch("/v1/projects/:id", { schema: { tags: ["projects"] } }, async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return;
    const id = uuid.safeParse((req.params as { id: string }).id);
    const body = PatchBody.safeParse(req.body);
    if (!id.success) return reply.code(404).send({ error: "not_found" });
    if (!body.success) return reply.code(400).send({ error: "invalid_body" });
    const result = await db.transaction(async (tx) => {
      const [p] = await tx
        .select()
        .from(projects)
        .where(and(eq(projects.id, id.data), eq(projects.ownerId, u)))
        .for("update");
      if (!p) return { code: 404 as const, body: { error: "not_found" } };
      if (p.rev !== body.data.baseRev)
        return { code: 409 as const, body: { error: "rev_conflict", rev: p.rev, doc: p.doc } };
      let next: Project;
      try {
        const patched = applyPatch(p.doc, body.data.ops as PatchOp[]);
        next = Project.parse(patched); // same Zod schema as the client
      } catch (e) {
        return {
          code: 422 as const,
          body: {
            error: "invalid_patch",
            detail: e instanceof PatchError ? e.message : "document failed schema validation",
          },
        };
      }
      const rev = p.rev + 1;
      await tx
        .update(projects)
        .set({ doc: next, rev, name: next.name, updatedAt: new Date() })
        .where(eq(projects.id, p.id));
      if (rev % 10 === 0)
        await tx.insert(projectVersions).values({ projectId: p.id, rev, doc: next });
      return { code: 200 as const, body: { id: p.id, rev }, next };
    });
    if (result.code === 200 && "next" in result) {
      const codes = await redis.smembers(`previewproj:${id.data}`);
      await Promise.all(
        codes.map((c) =>
          hub.publish(c, {
            type: "patch",
            rev: result.body.rev,
            ops: body.data.ops,
            doc: result.next,
          }),
        ),
      );
    }
    return reply.code(result.code).send(result.body);
  });

  app.delete("/v1/projects/:id", { schema: { tags: ["projects"] } }, async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return;
    const id = uuid.safeParse((req.params as { id: string }).id);
    if (!id.success) return reply.code(404).send({ error: "not_found" });
    const del = await db
      .delete(projects)
      .where(and(eq(projects.id, id.data), eq(projects.ownerId, u)))
      .returning({ id: projects.id });
    return del.length ? reply.code(204).send() : reply.code(404).send({ error: "not_found" });
  });

  app.get("/v1/projects/:id/versions", { schema: { tags: ["projects"] } }, async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return;
    const id = uuid.safeParse((req.params as { id: string }).id);
    if (!id.success || !(await owned(id.data, u)))
      return reply.code(404).send({ error: "not_found" });
    return {
      versions: await db
        .select({
          id: projectVersions.id,
          rev: projectVersions.rev,
          createdAt: projectVersions.createdAt,
        })
        .from(projectVersions)
        .where(eq(projectVersions.projectId, id.data))
        .orderBy(desc(projectVersions.rev)),
    };
  });

  // ---- preview relay ----
  app.post(
    "/v1/preview/sessions",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } }, schema: { tags: ["preview"] } },
    async (req, reply) => {
      const u = await requireUser(req, reply);
      if (!u) return;
      const body = z.object({ projectId: z.string().uuid() }).safeParse(req.body);
      if (!body.success) return reply.code(400).send({ error: "invalid_body" });
      if (!(await owned(body.data.projectId, u)))
        return reply.code(404).send({ error: "not_found" });
      const code = await hub.createSession(body.data.projectId, u);
      await redis.sadd(`previewproj:${body.data.projectId}`, code);
      await redis.expire(`previewproj:${body.data.projectId}`, 600);
      const publicApi = (env.PUBLIC_API_URL ?? `http://localhost:${env.PORT}`).replace(/\/+$/, "");
      return reply.code(201).send({
        code,
        // What the editor's QR code encodes; the companion app parses the same shape.
        pairUrl: `pocketloom://pair?s=${encodeURIComponent(publicApi)}&c=${code}`,
        wsUrl: `${env.PUBLIC_WS_URL}/v1/preview/ws?code=${code}`,
        expiresInSec: 600,
      });
    },
  );

  app.get(
    "/v1/preview/ws",
    { websocket: true, config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (socket, req) => {
      const code = String((req.query as { code?: string }).code ?? "").toUpperCase();
      const sess = /^[A-Z2-9]{6}$/.test(code) ? await hub.lookup(code) : null;
      if (!sess) {
        socket.close(4003, "invalid or expired code");
        return;
      }
      const [p] = await db.select().from(projects).where(eq(projects.id, sess.projectId));
      if (!p) {
        socket.close(4004, "project gone");
        return;
      }
      await hub.join(code, socket);
      socket.send(JSON.stringify({ type: "snapshot", rev: p.rev, doc: p.doc }));
    },
  );

  return app;
}
