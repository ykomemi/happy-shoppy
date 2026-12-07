import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { supabase, authProviders } from "../supabase";

// ─── sign in / create account ────────────────────────────────────────────────
// Google, Facebook and X appear when they're switched on in Supabase.
// Email accounts confirm their address before the first sign-in.

const ORIGIN = () => window.location.origin;
const MIN_PASSWORD = 8;

const GoogleMark = () => (
  <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
  </svg>
);
const FacebookMark = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
    <circle cx="12" cy="12" r="12" fill="#1877F2" />
    <path fill="#fff" d="M13.4 19.5v-6h2l.3-2.4h-2.3V9.6c0-.7.2-1.2 1.2-1.2h1.2V6.3c-.2 0-1-.1-1.8-.1-1.8 0-3 1.1-3 3.1v1.8h-2v2.4h2v6z" />
  </svg>
);
const XMark = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
    <path fill="currentColor" d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z" />
  </svg>
);

function errKey(error) {
  const m = (error?.message || "").toLowerCase();
  if (error?.status === 429 || m.includes("rate limit") || m.includes("security purposes")) return "rate";
  if (m.includes("invalid login")) return "invalid";
  if (m.includes("not confirmed")) return "unconfirmed";
  if (m.includes("already registered") || m.includes("already been registered")) return "exists";
  if (m.includes("password") && (m.includes("weak") || m.includes("short") || m.includes("pwned") || m.includes("known"))) return "weak";
  if (m.includes("signups not allowed") || m.includes("signup is disabled")) return "closed";
  if (m.includes("not authorized") || error?.code === "email_address_not_authorized") return "mailBlocked";
  if (!navigator.onLine || m.includes("fetch")) return "offline";
  return "failed";
}

function PasswordField({ value, onChange, autoComplete, label, inputRef }) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  return (
    <label className="f-label">
      <span className="f-head">{label}</span>
      <span className="pw-wrap">
        <input ref={inputRef} className="f-input" type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete} minLength={MIN_PASSWORD} required />
        <button type="button" className="pw-toggle" onClick={() => setShow(!show)} aria-pressed={show}>
          {show ? t("auth.hide") : t("auth.show")}
        </button>
      </span>
    </label>
  );
}

export function AuthScreen({ produce, onOAuth }) {
  const { t } = useTranslation();
  const [step, setStep] = useState("start"); // start | signin | signup | forgot | sent
  const [providers, setProviders] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [sent, setSent] = useState(null); // { kind: "confirm" | "reset", email }
  const [cooldown, setCooldown] = useState(0);
  const first = useRef();

  useEffect(() => { authProviders().then(setProviders); }, []);
  useEffect(() => { setErr(null); setTimeout(() => first.current?.focus(), 60); }, [step]);
  useEffect(() => {
    if (!cooldown) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const show = (p) => (p === "google" ? providers?.google !== false : !!providers?.[p]);
  const emailOn = providers?.email !== false;

  async function run(fn) {
    setBusy(true); setErr(null);
    try { await fn(); } catch (e) { setErr(errKey(e)); }
    setBusy(false);
  }

  const signIn = (e) => { e.preventDefault(); run(async () => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  }); };

  const signUp = (e) => { e.preventDefault(); run(async () => {
    if (password.length < MIN_PASSWORD) { setErr("short"); return; }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: { data: { full_name: name.trim() }, emailRedirectTo: ORIGIN() },
    });
    if (error) throw error;
    // Supabase hides whether an address is taken; an empty identity list means it is
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) { setErr("exists"); return; }
    if (!data.session) { setSent({ kind: "confirm", email: email.trim() }); setCooldown(60); setStep("sent"); }
  }); };

  const forgot = (e) => { e.preventDefault(); run(async () => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: ORIGIN() + "/?reset=1" });
    if (error) throw error;
    setSent({ kind: "reset", email: email.trim() }); setCooldown(60); setStep("sent");
  }); };

  const resend = () => run(async () => {
    const { error } = sent.kind === "reset"
      ? await supabase.auth.resetPasswordForEmail(sent.email, { redirectTo: ORIGIN() + "/?reset=1" })
      : await supabase.auth.resend({ type: "signup", email: sent.email, options: { emailRedirectTo: ORIGIN() } });
    if (error) throw error;
    setCooldown(60);
  });

  const legal = (
    <p className="auth-legal">
      {t("auth.legal1")} <a href="/terms.html">{t("auth.terms")}</a> {t("auth.legal2")} <a href="/privacy.html">{t("auth.privacy")}</a>.
    </p>
  );
  const errorLine = err && (
    <div className="auth-err" role="alert">
      {t(`auth.err.${err}`)}
      {err === "unconfirmed" && (
        <button type="button" className="link-btn" onClick={() => { setSent({ kind: "confirm", email: email.trim() }); setStep("sent"); }}>
          {t("auth.resendLink")}
        </button>
      )}
      {err === "exists" && <button type="button" className="link-btn" onClick={() => setStep("signin")}>{t("auth.signInInstead")}</button>}
    </div>
  );

  return (
    <div className={"login" + (step === "start" ? "" : " login-form")}>
      <div className="login-produce" aria-hidden>
        {produce.map((p, i) => (
          <span key={i} style={{ top: p.top, left: p.left, animationDelay: p.d + "s", rotate: p.r + "deg" }}>{p.e}</span>
        ))}
      </div>
      <div className="login-copy">
        <h1>{t("appTitle")}</h1>
        {step === "start" && <p>{t("login.tagline")}</p>}
      </div>

      {step === "start" && (
        <div className="auth-buttons">
          {show("google") && <button className="google-btn" onClick={() => onOAuth("google")}><GoogleMark />{t("auth.withGoogle")}</button>}
          {show("facebook") && <button className="google-btn" onClick={() => onOAuth("facebook")}><FacebookMark />{t("auth.withFacebook")}</button>}
          {show("x") && <button className="google-btn" onClick={() => onOAuth("x")}><XMark />{t("auth.withX")}</button>}
          {emailOn && <button className="email-btn" onClick={() => setStep("signin")}>{t("auth.withEmail")}</button>}
          <small>{t("login.footnote")}</small>
        </div>
      )}

      {step === "signin" && (
        <form className="auth-card" onSubmit={signIn}>
          <h2>{t("auth.signInTitle")}</h2>
          <label className="f-label"><span className="f-head">{t("auth.email")}</span>
            <input ref={first} className="f-input" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <PasswordField value={password} onChange={setPassword} autoComplete="current-password" label={t("auth.password")} />
          {errorLine}
          <button className="btn primary" disabled={busy || !email || !password}>{busy ? t("family.working") : t("auth.signIn")}</button>
          <div className="auth-links">
            <button type="button" className="link-btn" onClick={() => setStep("forgot")}>{t("auth.forgot")}</button>
            <button type="button" className="link-btn" onClick={() => setStep("signup")}>{t("auth.createInstead")}</button>
          </div>
          <button type="button" className="link-btn back" onClick={() => setStep("start")}>{t("auth.otherWays")}</button>
        </form>
      )}

      {step === "signup" && (
        <form className="auth-card" onSubmit={signUp}>
          <h2>{t("auth.signUpTitle")}</h2>
          <label className="f-label"><span className="f-head">{t("auth.name")}</span>
            <input ref={first} className="f-input" autoComplete="name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label className="f-label"><span className="f-head">{t("auth.email")}</span>
            <input className="f-input" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <PasswordField value={password} onChange={setPassword} autoComplete="new-password" label={t("auth.newPassword")} />
          <div className={"pw-hint" + (password && password.length < MIN_PASSWORD ? " bad" : "")}>{t("auth.passwordRule", { n: MIN_PASSWORD })}</div>
          {errorLine}
          <button className="btn primary" disabled={busy || !name.trim() || !email || password.length < MIN_PASSWORD}>{busy ? t("family.working") : t("auth.createAccount")}</button>
          {legal}
          <div className="auth-links">
            <button type="button" className="link-btn" onClick={() => setStep("signin")}>{t("auth.haveAccount")}</button>
          </div>
          <button type="button" className="link-btn back" onClick={() => setStep("start")}>{t("auth.otherWays")}</button>
        </form>
      )}

      {step === "forgot" && (
        <form className="auth-card" onSubmit={forgot}>
          <h2>{t("auth.forgotTitle")}</h2>
          <p className="auth-sub">{t("auth.forgotSub")}</p>
          <label className="f-label"><span className="f-head">{t("auth.email")}</span>
            <input ref={first} className="f-input" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          {errorLine}
          <button className="btn primary" disabled={busy || !email}>{busy ? t("family.working") : t("auth.sendReset")}</button>
          <button type="button" className="link-btn back" onClick={() => setStep("signin")}>{t("auth.backToSignIn")}</button>
        </form>
      )}

      {step === "sent" && sent && (
        <div className="auth-card">
          <div className="auth-mail" aria-hidden>✉️</div>
          <h2>{t("auth.checkEmail")}</h2>
          <p className="auth-sub">{t(sent.kind === "reset" ? "auth.sentReset" : "auth.sentConfirm", { email: sent.email })}</p>
          <p className="auth-sub small">{t("auth.spamHint")}</p>
          {errorLine}
          <button className="btn plain" disabled={busy || cooldown > 0} onClick={resend}>
            {cooldown > 0 ? t("auth.resendIn", { s: cooldown }) : t("auth.resend")}
          </button>
          <button type="button" className="link-btn back" onClick={() => setStep(sent.kind === "reset" ? "forgot" : "signup")}>{t("auth.differentEmail")}</button>
          <button type="button" className="link-btn back" onClick={() => setStep("signin")}>{t("auth.backToSignIn")}</button>
        </div>
      )}
    </div>
  );
}

// ─── opened a password-reset link: choose a new password ────────────────────
export function NewPasswordScreen({ onDone, showToast }) {
  const { t } = useTranslation();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  async function save(e) {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) { setErr("short"); return; }
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { setErr(errKey(error)); return; }
    showToast(t("auth.passwordSaved"));
    onDone();
  }
  return (
    <div className="login login-form">
      <div className="login-copy"><h1>{t("appTitle")}</h1></div>
      <form className="auth-card" onSubmit={save}>
        <h2>{t("auth.newPasswordTitle")}</h2>
        <PasswordField value={password} onChange={setPassword} autoComplete="new-password" label={t("auth.newPassword")} />
        <div className={"pw-hint" + (password && password.length < MIN_PASSWORD ? " bad" : "")}>{t("auth.passwordRule", { n: MIN_PASSWORD })}</div>
        {err && <div className="auth-err" role="alert">{t(`auth.err.${err}`)}</div>}
        <button className="btn primary" disabled={busy || password.length < MIN_PASSWORD}>{busy ? t("family.working") : t("auth.savePassword")}</button>
        <button type="button" className="link-btn back" onClick={onDone}>{t("auth.skipForNow")}</button>
      </form>
    </div>
  );
}
