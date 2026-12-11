import { Redis } from "ioredis";
import { buildApp } from "../src/app";
import { createDb, runMigrations } from "../src/db/client";
import { parseEnv } from "../src/env";

export const testEnv = () =>
  parseEnv({
    NODE_ENV: "test",
    PORT: "0",
    DATABASE_URL: "postgres://pocketloom:pocketloom@localhost:5432/pocketloom_test",
    REDIS_URL: "redis://localhost:6379/5",
    SESSION_SECRET: "test-secret-test-secret-test-secret-123",
    CORS_ORIGINS: "http://localhost:5173",
    DEV_RETURN_MAGIC_LINK: "true",
  });

export async function setup() {
  const env = testEnv();
  const { db, pool } = createDb(env.DATABASE_URL);
  await runMigrations(db);
  const redis = new Redis(env.REDIS_URL);
  await redis.flushdb();
  const app = await buildApp({ env, db, redis });
  return {
    app,
    env,
    db,
    redis,
    close: async () => {
      await app.close();
      redis.disconnect();
      await pool.end();
    },
  };
}
type App = Awaited<ReturnType<typeof setup>>["app"];

export async function login(app: App, email: string): Promise<string> {
  const ml = await app.inject({ method: "POST", url: "/v1/auth/magic-link", payload: { email } });
  const { token } = ml.json();
  const v = await app.inject({ method: "POST", url: "/v1/auth/verify", payload: { token } });
  const c = v.cookies.find((x) => x.name === "pl_session");
  if (!c) throw new Error("no session cookie");
  return `pl_session=${c.value}`;
}
