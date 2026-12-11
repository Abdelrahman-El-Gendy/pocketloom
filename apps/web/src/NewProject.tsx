import {
  appIdProblem,
  newProject,
  suggestAppId,
  TEMPLATES,
  type TemplateId,
  type ThemeChoice,
} from "@pocketloom/ppm";
import { ScreenView } from "@pocketloom/renderer-web";
import { Button } from "@pocketloom/ui";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, HttpError } from "./api";

const STEPS = ["Basics", "Look", "Template", "Review"] as const;
const HEX = /^#[0-9a-fA-F]{6}$/;

export function NewProject() {
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [appId, setAppId] = useState("");
  const [idTouched, setIdTouched] = useState(false);
  const [kind, setKind] = useState<ThemeChoice["kind"]>("material");
  const [custom, setCustom] = useState("#0F766E");
  const [template, setTemplate] = useState<TemplateId>("blank");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api.me().catch(() => nav("/login", { replace: true }));
  }, [nav]);

  const id = idTouched ? appId : name.trim() ? suggestAppId(name) : "";
  const idProblem = id ? appIdProblem(id) : null;
  const nameProblem = !name.trim()
    ? "Give the app a name."
    : name.trim().length > 100
      ? "Keep it under 100 characters."
      : null;
  const customBad = kind === "custom" && !HEX.test(custom);

  const stepOk = [!nameProblem && !appIdProblem(id), !customBad, true, true][step] as boolean;

  const preview = useMemo(() => {
    if (nameProblem || appIdProblem(id) || customBad) return null;
    const theme: ThemeChoice = kind === "custom" ? { kind, primary: custom } : { kind };
    return newProject({ name, appId: id, template, theme });
  }, [name, id, template, kind, custom, nameProblem, customBad]);

  const create = async () => {
    if (!preview) return;
    setBusy(true);
    setErr(null);
    try {
      const p = await api.createProject(preview);
      nav(`/p/${p.id}`);
    } catch (e) {
      setBusy(false);
      setErr(
        e instanceof HttpError && e.status === 401
          ? "Your session expired. Sign in again."
          : "Could not create the project. Try again.",
      );
    }
  };

  return (
    <div className="dash">
      <header className="topbar">
        <span className="brand">Pocketloom</span>
        <span className="spacer" />
        <Link to="/projects">Cancel</Link>
      </header>
      <main className="wiz" aria-labelledby="wiz-title">
        <h1 id="wiz-title">New project</h1>
        <ol className="wiz-steps" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined} data-done={i < step}>
              <span className="wiz-n">{i + 1}</span> {s}
            </li>
          ))}
        </ol>

        {step === 0 && (
          <section className="wiz-body" aria-label="Basics">
            <label className="field">
              App name
              <input
                className="pl-input"
                value={name}
                data-testid="wiz-name"
                onChange={(e) => setName(e.target.value)}
                aria-invalid={!!nameProblem && name.length > 0}
                // biome-ignore lint/a11y/noAutofocus: first field of the wizard
                autoFocus
              />
            </label>
            <label className="field">
              Bundle ID
              <input
                className="pl-input mono"
                value={id}
                data-testid="wiz-appid"
                onChange={(e) => {
                  setIdTouched(true);
                  setAppId(e.target.value.trim());
                }}
                aria-invalid={!!idProblem}
                aria-describedby="appid-hint"
              />
            </label>
            {idProblem ? (
              <p id="appid-hint" role="alert" className="field-error">
                {idProblem}
              </p>
            ) : (
              <p id="appid-hint" className="muted">
                Reverse-domain, lowercase, such as <code>com.studio.myapp</code>. It identifies the
                app in the stores and cannot change after you publish.
              </p>
            )}
            <p className="muted">
              The generated project targets Android and iOS together, so there is no platform choice
              here.
            </p>
          </section>
        )}

        {step === 1 && (
          <section className="wiz-body" aria-label="Look">
            <fieldset className="wiz-choices">
              <legend>Theme preset</legend>
              {(
                [
                  ["material", "Material-flavored", "Rounded 12dp corners, indigo primary."],
                  ["cupertino", "Cupertino-flavored", "10dp corners, system blue primary."],
                  [
                    "custom",
                    "Custom",
                    "Pick your own primary colour. Edit the rest later in Theme.",
                  ],
                ] as const
              ).map(([k, label, blurb]) => (
                <label key={k} className="wiz-choice" data-selected={kind === k}>
                  <input
                    type="radio"
                    name="theme"
                    checked={kind === k}
                    onChange={() => setKind(k)}
                  />
                  <span>
                    <strong>{label}</strong>
                    <span className="muted">{blurb}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {kind === "custom" && (
              <label className="field">
                Primary colour
                <input
                  className="pl-input mono"
                  value={custom}
                  aria-invalid={customBad}
                  onChange={(e) => setCustom(e.target.value)}
                />
                {customBad && (
                  <span role="alert" className="field-error">
                    Use a 6-digit hex colour such as #0F766E.
                  </span>
                )}
              </label>
            )}
          </section>
        )}

        {step === 2 && (
          <section className="wiz-body" aria-label="Template">
            <fieldset className="wiz-choices">
              <legend>Starting point</legend>
              {TEMPLATES.map((t) => (
                <label key={t.id} className="wiz-choice" data-selected={template === t.id}>
                  <input
                    type="radio"
                    name="template"
                    checked={template === t.id}
                    onChange={() => setTemplate(t.id)}
                  />
                  <span>
                    <strong>{t.label}</strong>
                    <span className="muted">
                      {t.blurb} {t.screens} screen{t.screens === 1 ? "" : "s"}
                      {t.capabilities.length ? ` · ${t.capabilities.join(", ")}` : ""}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          </section>
        )}

        {step === 3 && preview && (
          <section className="wiz-body wiz-review" aria-label="Review">
            <dl>
              <dt>Name</dt>
              <dd>{preview.name}</dd>
              <dt>Bundle ID</dt>
              <dd className="mono">{preview.appId}</dd>
              <dt>Theme</dt>
              <dd>
                {kind === "material"
                  ? "Material-flavored"
                  : kind === "cupertino"
                    ? "Cupertino-flavored"
                    : `Custom ${custom}`}
              </dd>
              <dt>Template</dt>
              <dd>
                {TEMPLATES.find((t) => t.id === template)?.label} · {preview.screens.length} screen
                {preview.screens.length === 1 ? "" : "s"}
              </dd>
            </dl>
            {preview.screens[0] && (
              <div className="wiz-thumb" aria-hidden="true">
                <div className="thumb-scale">
                  <ScreenView
                    screen={preview.screens[0]}
                    doc={{ theme: preview.theme, state: preview.state }}
                    ctx={{}}
                  />
                </div>
              </div>
            )}
          </section>
        )}

        {err && (
          <p role="alert" className="field-error">
            {err}
          </p>
        )}
        <div className="wiz-actions">
          <Button disabled={step === 0 || busy} onClick={() => setStep(step - 1)}>
            Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button
              variant="primary"
              data-testid="wiz-next"
              disabled={!stepOk}
              onClick={() => setStep(step + 1)}
            >
              Next
            </Button>
          ) : (
            <Button
              variant="primary"
              data-testid="wiz-create"
              disabled={busy || !preview}
              onClick={create}
            >
              {busy ? "Creating…" : "Create project"}
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}
