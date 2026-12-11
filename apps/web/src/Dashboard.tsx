import type { Project } from "@pocketloom/ppm";
import { ScreenView } from "@pocketloom/renderer-web";
import { Button, Dialog } from "@pocketloom/ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, HttpError, type ProjectSummary } from "./api";

type Load =
  | { s: "loading" }
  | { s: "error"; message: string }
  | { s: "ready"; items: ProjectSummary[] };
type Sort = "recent" | "name" | "screens";

export function ago(iso: string, now = Date.now()): string {
  const sec = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (sec < 60) return "just now";
  if (sec < 3600) return `${Math.floor(sec / 60)} min ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} h ago`;
  if (sec < 86400 * 7) return `${Math.floor(sec / 86400)} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function filterSort(items: ProjectSummary[], query: string, sort: Sort): ProjectSummary[] {
  const q = query.trim().toLowerCase();
  const list = items.filter(
    (p) => !q || p.name.toLowerCase().includes(q) || p.appId.toLowerCase().includes(q),
  );
  return [...list].sort((a, b) =>
    sort === "name"
      ? a.name.localeCompare(b.name)
      : sort === "screens"
        ? b.screens - a.screens
        : +new Date(b.updatedAt) - +new Date(a.updatedAt),
  );
}

/** A scaled-down render of the project's start screen, drawn with the same renderer as the canvas. */
function Thumb({ p }: { p: ProjectSummary }) {
  if (!p.startScreen) return <div className="thumb thumb-empty" aria-hidden="true" />;
  return (
    <div className="thumb" aria-hidden="true">
      <div className="thumb-scale">
        <ScreenView screen={p.startScreen} doc={{ theme: p.theme, state: p.state }} ctx={{}} />
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <ul className="proj-grid" aria-label="Loading projects">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="proj-card skeleton" aria-hidden="true">
          <div className="thumb" />
          <div className="sk-line" />
          <div className="sk-line short" />
        </li>
      ))}
    </ul>
  );
}

export function Dashboard() {
  const nav = useNavigate();
  const [load, setLoad] = useState<Load>({ s: "loading" });
  const [email, setEmail] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [menu, setMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<ProjectSummary | null>(null);
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoad({ s: "loading" });
    try {
      setLoad({ s: "ready", items: (await api.listProjects()).projects });
    } catch (e) {
      if (e instanceof HttpError && e.status === 401) {
        nav("/login", { replace: true });
        return;
      }
      setLoad({ s: "error", message: "Could not load your projects." });
    }
  }, [nav]);

  useEffect(() => {
    api
      .me()
      .then((u) => setEmail(u.email))
      .catch(() => nav("/login", { replace: true }));
    void refresh();
  }, [nav, refresh]);

  const shown = useMemo(
    () => (load.s === "ready" ? filterSort(load.items, query, sort) : []),
    [load, query, sort],
  );

  const duplicate = async (p: ProjectSummary) => {
    try {
      const full = await api.getProject(p.id);
      const copy: Project = { ...full.doc, name: `${p.name} copy` };
      await api.createProject(copy);
      setNotice(`Duplicated ${p.name}.`);
      await refresh();
    } catch {
      setNotice("Could not duplicate the project.");
    }
  };

  return (
    <div className="dash">
      <header className="topbar">
        <span className="brand">Pocketloom</span>
        <span className="spacer" />
        <span className="muted" data-testid="dash-user">
          {email}
        </span>
        <Button
          onClick={async () => {
            await api.logout().catch(() => undefined);
            nav("/login");
          }}
        >
          Sign out
        </Button>
      </header>
      <main className="dash-main">
        <div className="dash-head">
          <h1>Projects</h1>
          <Link
            to="/new"
            className="pl-btn btn-link"
            data-variant="primary"
            data-testid="new-project"
          >
            New project
          </Link>
        </div>
        {notice && (
          <p role="status" className="dash-notice">
            {notice}
          </p>
        )}
        <div className="dash-tools">
          <input
            className="pl-input"
            type="search"
            aria-label="Search projects"
            placeholder="Search by name or bundle ID"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <label className="dash-sort">
            Sort
            <select
              className="pl-input"
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
            >
              <option value="recent">Recently edited</option>
              <option value="name">Name</option>
              <option value="screens">Most screens</option>
            </select>
          </label>
          <fieldset className="seg" aria-label="Layout">
            {(["grid", "list"] as const).map((v) => (
              <button
                key={v}
                type="button"
                className="pl-btn"
                aria-pressed={view === v}
                onClick={() => setView(v)}
              >
                {v === "grid" ? "Grid" : "List"}
              </button>
            ))}
          </fieldset>
        </div>

        {load.s === "loading" && <Skeleton />}
        {load.s === "error" && (
          <div className="dash-empty" role="alert">
            <p>{load.message}</p>
            <Button onClick={() => void refresh()}>Try again</Button>
          </div>
        )}
        {load.s === "ready" && load.items.length === 0 && (
          <div className="dash-empty" data-testid="dash-empty">
            <h2>Create your first app</h2>
            <p className="muted">
              Start from a template or a blank screen. You can change anything later.
            </p>
            <Link to="/new" className="pl-btn btn-link" data-variant="primary">
              New project
            </Link>
          </div>
        )}
        {load.s === "ready" && load.items.length > 0 && shown.length === 0 && (
          <p className="muted" data-testid="dash-nomatch">
            No project matches “{query}”.
          </p>
        )}
        {load.s === "ready" && shown.length > 0 && (
          <ul className={view === "grid" ? "proj-grid" : "proj-list"} data-testid="proj-list">
            {shown.map((p) => (
              <li key={p.id} className="proj-card" data-testid="proj-card">
                <Link to={`/p/${p.id}`} className="proj-open" aria-label={`Open ${p.name}`}>
                  <Thumb p={p} />
                  <span className="proj-name">{p.name}</span>
                  <span className="muted proj-meta">
                    {p.screens} screen{p.screens === 1 ? "" : "s"} · {p.appId}
                  </span>
                  <span className="muted proj-meta">Edited {ago(p.updatedAt)}</span>
                </Link>
                <div className="proj-menu">
                  <button
                    type="button"
                    className="pl-icon-btn"
                    aria-label={`Actions for ${p.name}`}
                    aria-expanded={menu === p.id}
                    onClick={() => setMenu(menu === p.id ? null : p.id)}
                  >
                    ⋯
                  </button>
                  {menu === p.id && (
                    <div className="menu" role="menu">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenu(null);
                          setRenaming(p);
                        }}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenu(null);
                          void duplicate(p);
                        }}
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="danger"
                        onClick={() => {
                          setMenu(null);
                          setDeleting(p);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>

      {renaming && (
        <RenameDialog
          p={renaming}
          onClose={() => setRenaming(null)}
          onDone={async (msg) => {
            setRenaming(null);
            setNotice(msg);
            await refresh();
          }}
        />
      )}
      <Dialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete project"
      >
        <p>
          Delete <strong>{deleting?.name}</strong>? This removes its screens and version history and
          cannot be undone.
        </p>
        <Button
          data-testid="confirm-delete"
          onClick={async () => {
            const target = deleting;
            setDeleting(null);
            if (!target) return;
            try {
              await api.deleteProject(target.id);
              setNotice(`Deleted ${target.name}.`);
              await refresh();
            } catch {
              setNotice("Could not delete the project.");
            }
          }}
        >
          Delete {deleting?.name}
        </Button>
      </Dialog>
    </div>
  );
}

function RenameDialog({
  p,
  onClose,
  onDone,
}: {
  p: ProjectSummary;
  onClose: () => void;
  onDone: (msg: string) => void | Promise<void>;
}) {
  const [name, setName] = useState(p.name);
  const [err, setErr] = useState<string | null>(null);
  const bad = name.trim().length === 0 || name.trim().length > 100;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Rename project">
      <form
        style={{ display: "grid", gap: 8 }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (bad) return;
          try {
            await api.renameProject(p.id, p.rev, name.trim());
            await onDone(`Renamed to ${name.trim()}.`);
          } catch (x) {
            setErr(
              x instanceof HttpError && x.status === 409
                ? "Someone edited this project. Reload and try again."
                : "Could not rename the project.",
            );
          }
        }}
      >
        <label className="field">
          Name
          <input
            className="pl-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </label>
        {err && (
          <p role="alert" className="field-error">
            {err}
          </p>
        )}
        <Button variant="primary" type="submit" disabled={bad}>
          Save name
        </Button>
      </form>
    </Dialog>
  );
}
