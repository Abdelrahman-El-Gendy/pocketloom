import { Redis } from "ioredis";
import { buildApp } from "./app";
import { createDb, runMigrations } from "./db/client";
import { parseEnv } from "./env";

process.loadEnvFile?.(new URL("../.env", import.meta.url).pathname);
const env = parseEnv();
const { db } = createDb(env.DATABASE_URL);
await runMigrations(db);
const app = await buildApp({ env, db, redis: new Redis(env.REDIS_URL) });
await app.listen({ port: env.PORT, host: env.HOST });
