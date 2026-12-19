import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Segmented } from "./Segmented";
import { THEMES, THEME_ORDER } from "../theme";
import { KINDS } from "../kinds";
import { TopBar } from "./ListPage";
import { FamilySection } from "./FamilyPages";
import { LANGS } from "../langs";
import { LolaAvatar, assistantName } from "./Lola";
import { pushStatus, enablePush, disablePush, loadNotify, saveNotify, syncReminders, sendTest, NOTIFY_KINDS } from "../notify";

const LANGUAGES = Object.entries(LANGS).map(([value, l]) => ({ value, label: l.label }));

function Section({ title, children, note }) {
  return (
    <>
      <div className="section-head"><span>{title}</span></div>
      <div className="group">{children}</div>
      {note && <div className="group-note">{note}</div>}
    </>
  );
}

// Turn on once per phone; then choose which lists remind you
function NotifySection({ user, showToast }) {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState(pushStatus);
  const [pref, setPref] = useState(loadNotify);
  const [busy, setBusy] = useState(false);
  const sync = (force) => syncReminders({ user, t, lang: i18n.language, force }).catch((e) => console.warn(e));
  useEffect(() => { const f = () => setStatus(pushStatus()); document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); }, []);

  async function turnOn() {
    setBusy(true);
    try {
      const r = await enablePush(i18n.language);
      setStatus(pushStatus());
      if (r === "on") { setPref(loadNotify()); await sync(true); showToast?.(t("notify.turnedOn")); }
      else if (r === "not-ready") showToast?.(t("notify.notReady"));
    } catch (e) { console.warn(e); showToast?.(t("notify.failed")); }
    setBusy(false);
  }
  async function turnOff() { await disablePush(); setStatus(pushStatus()); setPref(loadNotify()); }
  function toggleKind(k) {
    const next = { ...pref, kinds: { ...pref.kinds, [k]: !pref.kinds[k] } };
    saveNotify(next); setPref(next); sync(true);
  }
  async function test() {
    try { await sendTest(user, t); showToast?.(t("notify.testSent")); } catch { showToast?.(t("notify.failed")); }
  }

  const note = { "ios-install": t("notify.iosInstall"), unsupported: t("notify.unsupported"), blocked: t("notify.blocked") }[status]
    || (status === "on" ? t("notify.onNote") : t("notify.offNote"));
  return (
    <Section title={t("notify.title")} note={note}>
      {status === "off" && (
        <button className="cell notify-on" onClick={turnOn} disabled={busy || !user}>
          <Icon.Bell style={{ width: 22, height: 22 }} /><span className="cell-label">{t("notify.turnOn")}</span>
        </button>
      )}
      {status === "on" && <>
        {NOTIFY_KINDS.map((k) => (
          <label key={k} className="cell notify-kind">
            <span className="cell-label">{t(`kinds.${k}.name`)}<small>{t(`notify.when.${k}`)}</small></span>
            <input type="checkbox" className="switch" checked={!!pref.kinds[k]} onChange={() => toggleKind(k)} />
          </label>
        ))}
        <button className="cell" onClick={test}><Icon.Bell style={{ width: 22, height: 22 }} /><span className="cell-label">{t("notify.test")}</span></button>
        <button className="cell destructive" onClick={turnOff}><span className="cell-label">{t("notify.turnOff")}</span></button>
      </>}
      {(status === "blocked" || status === "unsupported" || status === "ios-install") && (
        <div className="cell muted-cell"><Icon.Bell style={{ width: 22, height: 22 }} /><span className="cell-label">{t("notify.unavailable")}</span></div>
      )}
    </Section>
  );
}

export function SettingsPage({ settings, setSettings, memory, onClearHistory, onClearMemory, user, logout, activeList, onBack, showToast, fam, thumbsState }) {
  const { t } = useTranslation();
  const name = user?.user_metadata?.full_name || user?.email || "";
  const avatar = user?.user_metadata?.avatar_url;

  return (
    <div className="page">
      <TopBar onBack={onBack} title={t("settings.title")} />

      <Section title={t("settings.language")}>
        {LANGUAGES.map((l) => {
          const on = settings.language === l.value;
          return (
            <button key={l.value} className="cell lang" aria-pressed={on} lang={l.value}
              onClick={() => setSettings((s) => ({ ...s, language: l.value }))}>
              <span className="cell-label">{l.label}</span>
              {on && <Icon.Check className="lang-check" />}
            </button>
          );
        })}
      </Section>

      <Section title={t("lola.title")} note={t("lola.settingsNote")}>
        <label className="cell lola-cell">
          <LolaAvatar size={36} who={settings.assistant || "lola"} />
          <span className="cell-label">{t("lola.talk")}<small>{t("lola.talkSub")}</small></span>
          <input type="checkbox" className="switch" checked={!!settings.lola} data-testid="lola-switch" aria-label={t("lola.talk")}
            onChange={(e) => setSettings((s) => ({ ...s, lola: e.target.checked }))} />
        </label>
        {settings.lola && ["lola", "butler"].map((who) => {
          const on = (settings.assistant || "lola") === who;
          return (
            <button key={who} className="cell lola-cell lola-pick" aria-pressed={on} data-testid={"pick-" + who}
              onClick={() => setSettings((s) => ({ ...s, assistant: who }))}>
              <LolaAvatar size={36} who={who} />
              <span className="cell-label">{assistantName(who)}<small>{t("lola.pick." + who)}</small></span>
              {on && <Icon.Check className="lang-check" />}
            </button>
          );
        })}
      </Section>

      <Section title={t("settings.startWith")}>
        {[["overview", "startOverview"], ["list", "startLists"], ["last", "startLast"]].map(([value, key]) => {
          const on = (settings.startPage || "overview") === value;
          return (
            <button key={value} className="cell start-cell" aria-pressed={on}
              onClick={() => setSettings((s) => ({ ...s, startPage: value }))}>
              <span className="cell-label">{t("settings." + key)}<span className="cell-sub">{t("settings." + key + "Sub")}</span></span>
              {on && <Icon.Check className="lang-check" />}
            </button>
          );
        })}
      </Section>

      <NotifySection user={user} showToast={showToast} />

      {user && (
        <Section title={t("settings.account")}>
          <div className="profile">
            {avatar
              ? <img className="avatar" src={avatar} alt="" referrerPolicy="no-referrer" />
              : <span className="avatar">{name.slice(0, 1).toUpperCase()}</span>}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="name">{name}</div>
              <div className="mail">{user.email}</div>
            </div>
          </div>
          <div className="sync">
            {activeList === "family" ? <span className="live-dot" /> : <Icon.Person style={{ width: 18, height: 18 }} />}
            {activeList === "family" ? t("settings.syncFamily") : t("settings.syncMy")}
          </div>
        </Section>
      )}

      {fam && <FamilySection user={user} fam={fam} showToast={showToast} />}

      <Section title={t("settings.appearance")}>
        <div className="swatches">
          {THEME_ORDER.map((key) => {
            const th = THEMES[key];
            const on = settings.theme === key;
            return (
              <button key={key} className="swatch" aria-pressed={on} onClick={() => setSettings((s) => ({ ...s, theme: key }))}>
                <div className="chips-mini">
                  {(th.followsKind
                    ? [KINDS.shopping.color, KINDS.travel.color, KINDS.notes.color, th.bg]
                    : [th.accent, th.accent2, th.tag, th.bg]
                  ).map((c, i) => <i key={i} style={{ background: c }} />)}
                </div>
                <div className="sw-name">{t("themeNames." + key)}{on && <Icon.Check />}</div>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title={t("settings.thumbs")} note={t("settings.thumbsNote." + (settings.cardThumbs === "photos" ? thumbsState || "ready" : "icons"))}>
        <div className="seg-cell">
          <Segmented
            value={settings.cardThumbs === "photos" ? "photos" : "icons"}
            onChange={(v) => setSettings((s) => ({ ...s, cardThumbs: v }))}
            options={[{ value: "icons", label: t("settings.thumbsIcons") }, { value: "photos", label: t("settings.thumbsPhotos") }]}
          />
        </div>
      </Section>

      <Section title={t("expenses.settingsTitle")} note={t("expenses.currencyNote")}>
        {[["EUR", t("expenses.currencyEUR")], ["USD", t("expenses.currencyUSD")]].map(([code, label]) => {
          const on = (settings.currency || "EUR") === code;
          return (
            <button key={code} className="cell cur-cell" aria-pressed={on} onClick={() => setSettings((s) => ({ ...s, currency: code }))}>
              <span className="cur-badge" aria-hidden>{code === "USD" ? "$" : "€"}</span>
              <span className="cell-label">{label}</span>
              {on && <Icon.Check className="lang-check" />}
            </button>
          );
        })}
      </Section>

      <Section title={t("settings.historyLimit")} note={t("settings.historyLimitSub")}>
        <div className="seg-cell">
          <Segmented
            value={settings.historyLimit}
            onChange={(v) => setSettings((s) => ({ ...s, historyLimit: v }))}
            options={[2, 3, 5, 10].map((n) => ({ value: n, label: String(n) }))}
          />
        </div>
      </Section>

      <Section title={t("settings.data")}>
        <button className="cell destructive" onClick={onClearHistory}>
          <Icon.Trash style={{ width: 22, height: 22 }} /><span className="cell-label">{t("settings.clearHistory")}</span>
        </button>
        <button className={"cell destructive" + (memory.length ? "" : " disabled")} onClick={onClearMemory}>
          <Icon.Broom style={{ width: 22, height: 22 }} /><span className="cell-label">{t("settings.clearMemory")}</span>
        </button>
      </Section>

      {user && (
        <div style={{ margin: "28px 16px 0" }}>
          <div className="group">
            <button className="cell" onClick={logout} style={{ justifyContent: "center", color: "var(--danger)", fontWeight: 600 }}>
              <Icon.Logout style={{ width: 20, height: 20 }} />{t("settings.signOut")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
