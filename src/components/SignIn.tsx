"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
import { explain } from "@/lib/accounts";

export function SignIn({ db }: { db: SupabaseClient }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const attempt = async (work: () => Promise<{ error: Parameters<typeof explain>[0] | null }>) => {
    setBusy(true);
    setError("");
    try {
      const { error: problem } = await work();
      if (problem) setError(explain(problem));
      return !problem;
    } catch (e) {
      setError(explain({ message: String(e) }));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await attempt(() => db.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } }));
    if (ok) setSent(true);
  };
  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    await attempt(() => db.auth.verifyOtp({ email: email.trim(), token: code.replace(/\s/g, ""), type: "email" }));
  };

  return (
    <main className="sign-in">
      <h1>Drawer</h1>
      {!sent ? (
        <form key="email" onSubmit={send}>
          <h2>Open your closet</h2>
          <p>Enter your email and we&rsquo;ll send a code to sign in. Drawer is by invitation for now.</p>
          <label className="field"><span>Email</span>
            <input className="input" type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {error && <p role="alert" className="problem">{error}</p>}
          <button className="button primary wide" disabled={busy}>{busy ? "Sending" : "Send code"}</button>
        </form>
      ) : (
        <form key="code" onSubmit={verify}>
          <h2>Check your email</h2>
          <p>We sent a code to {email.trim()}. It can take a minute to arrive.</p>
          <label className="field"><span>Code</span>
            <input className="input code" inputMode="numeric" autoComplete="one-time-code" required autoFocus pattern="[0-9 ]{6,12}" title="The number from the email" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          {error && <p role="alert" className="problem">{error}</p>}
          <button className="button primary wide" disabled={busy}>{busy ? "Signing in" : "Sign in"}</button>
          <button type="button" className="text" onClick={() => { setSent(false); setCode(""); setError(""); }}>Use another email or send a new code</button>
        </form>
      )}
    </main>
  );
}
