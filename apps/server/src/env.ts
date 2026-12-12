import { existsSync } from "node:fs";
import { z } from "zod";

/**
 * Loads a `.env` file into the environment when there is one. A container passes its settings as real
 * environment variables and has no file, which must not be an error; variables already set always win.
 */
export function loadDotEnv(file: string): void {
  if (existsSync(file)) process.loadEnvFile(file);
}

const Env = z.object({
  PORT: z.coerce.number().default(8081),
  HOST: z.string().default("0.0.0.0"),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  SESSION_SECRET: z.string().min(32),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  PUBLIC_WS_URL: z.string().default("ws://localhost:8081"),
  /** Address a handset can reach this API at (LAN IP for a real phone). Defaults to localhost:PORT. */
  PUBLIC_API_URL: z.string().url().optional(),
  DEV_RETURN_MAGIC_LINK: z.enum(["true", "false"]).default("false"),
  /** Multiplies every rate limit. Raise only for automated test runs from one machine; keep 1 in production. */
  RATE_LIMIT_SCALE: z.coerce.number().min(1).default(1),
  NODE_ENV: z.string().default("development"),
});
export type Env = z.infer<typeof Env>;
export const parseEnv = (src: Record<string, string | undefined> = process.env): Env =>
  Env.parse(src);
