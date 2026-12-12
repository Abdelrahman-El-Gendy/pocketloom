import { writeFileSync } from "node:fs";
import { Redis } from "ioredis";
import { buildApp } from "./app";
import { createDb } from "./db/client";
import { loadDotEnv, parseEnv } from "./env";

loadDotEnv(new URL("../.env", import.meta.url).pathname);
const env = parseEnv();
const redis = new Redis(env.REDIS_URL, { lazyConnect: true });
const app = await buildApp({ env, db: createDb(env.DATABASE_URL).db, redis });
await app.ready();
writeFileSync(new URL("../openapi.json", import.meta.url), JSON.stringify(app.swagger(), null, 2));
await app.close();
process.exit(0);
