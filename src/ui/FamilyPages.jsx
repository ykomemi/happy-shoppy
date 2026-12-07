import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Sheet } from "./Sheet";
import { inviteInfo, createInvite, inviteLink, listMembers, removeMember } from "../family";

const firstOf = (s) => (s || "").trim().split(/\s+/)[0] || "";
const lastOf = (s) => { const p = (s || "").trim().split(/\s+/); return p.length > 1 ? p[p.length - 1] : ""; };
const initial = (s) => (s || "?").trim().charAt(0).toUpperCase();

function useInvite(code) {
  const [info, setInfo] = useState(undefined); // undefined = loading, null = invalid
  useEffect(() => {
    if (!code) { setInfo(null); return; }
    let on = true;
    inviteInfo(code).then((i) => on && setInfo(i || null)).catch(() => on && setInfo(null));
    return () => { on = false; };
  }, [code]);
  return info;
}

const errText = (t, e) => t(`family.err.${e?.code || "failed"}`, { defaultValue: t("family.err.failed") });

// ─── first time: start a family or join one ─────────────────────────────────
export function FamilySetup({ user, fam, invite, onDropInvite, showToast }) {
  const { t } = useTranslation();
  const full = user?.user_metadata?.full_name || "";
  const [name, setName] = useState(() => (lastOf(full) ? t("family.defaultName", { last: lastOf(full) }) : t("family.defaultNameFirst", { first: firstOf(full) || t("family.my") })));
  const [code, setCode] = useState(invite || "");
  const [busy, setBusy] = useState(null);
  const info = useInvite(invite);

  async function run(what, fn) {
    setBusy(what);
    try { await fn(); } catch (e) { showToast(errText(t, e)); }
    setBusy(null);
  }
  return (
    <div className="family-setup">
      <div className="fs-head">
        <h1>{t("family.setupTitle", { first: firstOf(full) })}</h1>
        <p>{t("family.setupSub")}</p>
      </div>

      {invite && info && (
        <div className="fs-card invited">
          <div className="fs-invite">
            <span className="fam-avatar big" aria-hidden>{initial(info.family)}</span>
            <div>
              <div className="fs-invite-title">{t("family.invitedTo", { name: info.family })}</div>
              <div className="fs-invite-sub">{t("family.memberCount", { count: info.members })}</div>
            </div>
          </div>
          <button className="btn primary" disabled={!!busy} onClick={() => run("join", () => fam.join(invite))}>{t("family.join", { name: info.family })}</button>
          <button className="btn plain" onClick={onDropInvite}>{t("family.notThisOne")}</button>
        </div>
      )}
      {invite && info === null && <div className="fs-card warn">{t("family.err.invalid_invite")}</div>}

      {!(invite && info) && <>
        <div className="fs-card">
          <h2>{t("family.startTitle")}</h2>
          <p>{t("family.startSub")}</p>
          <label className="f-label"><span className="f-head">{t("family.name")}</span>
            <input className="f-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="btn primary" disabled={!name.trim() || !!busy} onClick={() => run("create", () => fam.create(name))}>
            {busy === "create" ? t("family.working") : t("family.start")}
          </button>
        </div>
        <div className="fs-or"><span>{t("family.or")}</span></div>
        <div className="fs-card">
          <h2>{t("family.joinTitle")}</h2>
          <p>{t("family.joinSub")}</p>
          <label className="f-label"><span className="f-head">{t("family.code")}</span>
            <input className="f-input code-input" value={code} maxLength={8} autoCapitalize="characters" autoComplete="off" spellCheck={false}
              placeholder="ABCD2345" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
          </label>
          <button className="btn plain strong" disabled={code.length < 8 || !!busy} onClick={() => run("join", () => fam.join(code))}>
            {busy === "join" ? t("family.working") : t("family.joinButton")}
          </button>
        </div>
      </>}
    </div>
  );
}

// ─── already in a family and opened someone's invite link ───────────────────
export function JoinPrompt({ code, fam, onClose, showToast }) {
  const { t } = useTranslation();
  const info = useInvite(code);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (info === null) { showToast(t("family.err.invalid_invite")); onClose(); }
    else if (info?.mine) { showToast(t("family.alreadyIn", { name: info.family })); onClose(); }
  }, [info]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!info || info.mine) return null;
  return (
    <Sheet onClose={onClose} label={t("family.invitedTo", { name: info.family })}>
      {(close) => (
        <>
          <div className="sheet-hero">
            <span className="fam-avatar big" aria-hidden>{initial(info.family)}</span>
            <h3>{t("family.invitedTo", { name: info.family })}</h3>
            <p>{t("family.switchWarn", { current: fam.family?.name })}</p>
          </div>
          <div className="sheet-actions">
            <button className="btn primary" disabled={busy} onClick={async () => {
              setBusy(true);
              try { const f = await fam.join(code, true); close(() => showToast(t("family.joined", { name: f.name }))); }
              catch (e) { setBusy(false); showToast(errText(t, e)); }
            }}>{t("family.switch", { name: info.family })}</button>
            <button className="btn plain" onClick={() => close()}>{t("family.stay", { name: fam.family?.name })}</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

// ─── Settings → Family ───────────────────────────────────────────────────────
export function FamilySection({ user, fam, showToast }) {
  const { t } = useTranslation();
  const [members, setMembers] = useState(null);
  const [sheet, setSheet] = useState(null); // "invite" | "rename" | "leave" | {remove: member}
  const owner = fam.family?.role === "owner";
  const load = () => listMembers().then(setMembers).catch(() => setMembers((m) => m || []));
  useEffect(() => { if (fam.family) load(); }, [fam.family?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!fam.family) return null;
  const alone = members && members.length <= 1;

  return (
    <>
      <div className="section-head"><span>{t("family.title")}</span></div>
      <div className="group">
        <button className="cell fam-name-cell" onClick={() => owner && setSheet("rename")} disabled={!owner}>
          <span className="fam-avatar" aria-hidden>{initial(fam.family.name)}</span>
          <span className="cell-label"><b>{fam.family.name}</b><small>{owner ? t("family.youOwn") : t("family.youMember")}</small></span>
          {owner && <Icon.Pencil style={{ width: 18, height: 18, color: "var(--muted)" }} />}
        </button>
        {(members || []).map((m) => (
          <div className="cell member" key={m.user_id}>
            <span className="member-dot" aria-hidden>{initial(m.display_name)}</span>
            <span className="cell-label">{m.display_name || t("family.someone")}{m.user_id === user?.id && <em> {t("family.you")}</em>}</span>
            {m.role === "owner" && <span className="role-badge">{t("family.owner")}</span>}
            {owner && m.user_id !== user?.id && (
              <button className="place-x" onClick={() => setSheet({ remove: m })} aria-label={t("family.remove", { name: m.display_name })}><Icon.X /></button>
            )}
          </div>
        ))}
        <button className="cell notify-on invite-cell" onClick={() => setSheet("invite")}><Icon.People style={{ width: 22, height: 22 }} /><span className="cell-label">{t("family.invite")}</span></button>
      </div>
      <div className="group-note">{t("family.privacyNote")}</div>
      <div className="group" style={{ marginTop: 12 }}>
        <button className="cell destructive" onClick={() => setSheet("leave")}><span className="cell-label">{t("family.leave")}</span></button>
      </div>

      {sheet === "invite" && <InviteSheet familyName={fam.family.name} onClose={() => setSheet(null)} showToast={showToast} />}
      {sheet === "rename" && <RenameSheet fam={fam} onClose={() => setSheet(null)} showToast={showToast} />}
      {sheet === "leave" && (
        <Sheet onClose={() => setSheet(null)} label={t("family.leave")}>
          {(close) => (
            <>
              <div className="sheet-hero"><h3>{t("family.leaveTitle", { name: fam.family.name })}</h3>
                <p>{alone ? t("family.leaveLast") : t("family.leaveSub")}</p></div>
              <div className="sheet-actions">
                <button className="btn primary danger" onClick={async () => {
                  try { await fam.leave(); close(); } catch (e) { showToast(errText(t, e)); }
                }}>{alone ? t("family.leaveDelete") : t("family.leave")}</button>
                <button className="btn plain" onClick={() => close()}>{t("settings.cancel")}</button>
              </div>
            </>
          )}
        </Sheet>
      )}
      {sheet?.remove && (
        <Sheet onClose={() => setSheet(null)} label={t("family.remove", { name: sheet.remove.display_name })}>
          {(close) => (
            <>
              <div className="sheet-hero"><h3>{t("family.removeTitle", { name: sheet.remove.display_name })}</h3><p>{t("family.removeSub")}</p></div>
              <div className="sheet-actions">
                <button className="btn primary danger" onClick={async () => {
                  try { await removeMember(sheet.remove.user_id); close(load); } catch (e) { showToast(errText(t, e)); }
                }}>{t("family.removeButton")}</button>
                <button className="btn plain" onClick={() => close()}>{t("settings.cancel")}</button>
              </div>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}

function InviteSheet({ familyName, onClose, showToast }) {
  const { t } = useTranslation();
  const [code, setCode] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => { createInvite().then(setCode).catch(() => setErr(true)); }, []);
  const link = code ? inviteLink(code) : "";
  const text = t("family.inviteText", { name: familyName, link });
  async function share() {
    if (navigator.share) { try { await navigator.share({ title: "Listas", text }); return; } catch { return; } }
    copy();
  }
  async function copy() {
    try { await navigator.clipboard.writeText(text); showToast(t("family.copied")); } catch { showToast(link); }
  }
  return (
    <Sheet onClose={onClose} label={t("family.invite")}>
      {(close) => (
        <>
          <div className="sheet-hero"><h3>{t("family.inviteTitle", { name: familyName })}</h3><p>{t("family.inviteSub")}</p></div>
          {err ? <div className="fs-card warn">{t("family.err.failed")}</div> : (
            <div className="invite-code" aria-live="polite">{code ? code.replace(/(.{4})/, "$1 ") : "···· ····"}</div>
          )}
          <div className="sheet-actions">
            <button className="btn primary" disabled={!code} onClick={share}><Icon.Share style={{ width: 19, height: 19 }} />{t("family.shareLink")}</button>
            <button className="btn plain" disabled={!code} onClick={copy}>{t("family.copy")}</button>
            <button className="btn plain" onClick={() => close()}>{t("family.done")}</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

function RenameSheet({ fam, onClose, showToast }) {
  const { t } = useTranslation();
  const [name, setName] = useState(fam.family.name || "");
  return (
    <Sheet onClose={onClose} label={t("family.rename")}>
      {(close) => (
        <form className="exp-form" onSubmit={async (e) => {
          e.preventDefault();
          try { await fam.rename(name); close(() => showToast(t("family.renamed"))); } catch (er) { showToast(errText(t, er)); }
        }}>
          <div className="form-head"><h3>{t("family.rename")}</h3></div>
          <input className="f-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-label={t("family.name")} />
          <div className="sheet-actions" style={{ marginTop: 12 }}>
            <button type="submit" className="btn primary" disabled={!name.trim()}>{t("expenses.save")}</button>
            <button type="button" className="btn plain" onClick={() => close()}>{t("settings.cancel")}</button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
