import { Button } from "@pocketloom/ui";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "./api";

export function Login() {
  const [email, setEmail] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const nav = useNavigate();
  return (
    <main className="pad" style={{ maxWidth: 420, margin: "60px auto", display: "grid", gap: 12 }}>
      <h1>Sign in to Pocketloom</h1>
      <form
        style={{ display: "grid", gap: 8 }}
        onSubmit={async (e) => {
          e.preventDefault();
          setMsg(null);
          try {
            const r = await api.magicLink(email);
            if (r.token) {
              setLink(r.token);
              setMsg("Dev mode: magic link generated.");
            } else setMsg("Check your email for a sign-in link.");
          } catch {
            setMsg("Could not reach the server.");
          }
        }}
      >
        <label className="field">
          Email
          <input
            className="pl-input"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <Button variant="primary" type="submit">
          Send magic link
        </Button>
      </form>
      {msg && <p role="status">{msg}</p>}
      {link && (
        <Button onClick={() => nav(`/auth/verify?token=${link}`)}>Open dev magic link</Button>
      )}
      <Link to="/">Back to the local demo</Link>
    </main>
  );
}

export function Verify() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const t = params.get("token");
    if (!t) {
      setErr("Missing token");
      return;
    }
    api
      .verify(t)
      .then(() => nav("/projects", { replace: true }))
      .catch(() => setErr("This link is invalid or expired."));
  }, [params, nav]);
  return (
    <main className="pad">
      {err ? (
        <>
          <p role="alert">{err}</p>
          <Link to="/login">Try again</Link>
        </>
      ) : (
        <p>Signing you in…</p>
      )}
    </main>
  );
}
