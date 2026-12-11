import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: { baseURL: "http://localhost:5173", screenshot: "only-on-failure" },
  webServer: {
    command: "pnpm dev",
    env: { VITE_API_URL: process.env.E2E_API_URL ?? "http://localhost:8081" },
    url: "http://localhost:5173",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
