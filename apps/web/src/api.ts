import type { Project, Screen } from "@pocketloom/ppm";

export const API_URL: string =
  (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:8081";
export class HttpError extends Error {
  constructor(
    public status: number,
    public body: unknown,
  ) {
    super(`HTTP ${status}`);
  }
}
export class NetworkError extends Error {}

export interface ProjectSummary {
  id: string;
  name: string;
  rev: number;
  updatedAt: string;
  appId: string;
  screens: number;
  theme: Project["theme"];
  state: Project["state"];
  startScreen?: Screen;
}

export type Fetch = typeof fetch;
export function createApi(f: Fetch = (...a) => fetch(...a), base = API_URL) {
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await f(`${base}${path}`, {
        method,
        credentials: "include",
        headers: body === undefined ? {} : { "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new NetworkError("network");
    }
    if (res.status === 204) return undefined as T;
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new HttpError(res.status, json);
    return json as T;
  }
  return {
    me: () => call<{ id: string; email: string }>("GET", "/v1/auth/me"),
    magicLink: (email: string) =>
      call<{ ok: true; devLink?: string; token?: string }>("POST", "/v1/auth/magic-link", {
        email,
      }),
    verify: (token: string) => call<{ ok: true }>("POST", "/v1/auth/verify", { token }),
    logout: () => call<{ ok: true }>("POST", "/v1/auth/logout"),
    listProjects: () => call<{ projects: ProjectSummary[] }>("GET", "/v1/projects"),
    deleteProject: (id: string) => call<void>("DELETE", `/v1/projects/${id}`),
    renameProject: (id: string, baseRev: number, name: string) =>
      call<{ id: string; rev: number }>("PATCH", `/v1/projects/${id}`, {
        baseRev,
        ops: [{ op: "replace", path: "/name", value: name }],
      }),
    createProject: (doc: Project) =>
      call<{ id: string; rev: number; doc: Project }>("POST", "/v1/projects", { doc }),
    getProject: (id: string) =>
      call<{ id: string; rev: number; doc: Project }>("GET", `/v1/projects/${id}`),
    patchProject: (id: string, baseRev: number, ops: unknown[]) =>
      call<{ id: string; rev: number }>("PATCH", `/v1/projects/${id}`, { baseRev, ops }),
    createPreview: (projectId: string) =>
      call<{ code: string; pairUrl: string; wsUrl: string; expiresInSec: number }>(
        "POST",
        "/v1/preview/sessions",
        {
          projectId,
        },
      ),
  };
}
export type Api = ReturnType<typeof createApi>;
export const api = createApi();
