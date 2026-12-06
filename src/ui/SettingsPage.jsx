import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Segmented } from "./Segmented";
import { THEMES, THEME_ORDER } from "../theme";
import { KINDS } from "../kinds";
import { TopBar } from "./ListPage";

const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "es", label: "Español" },
  { value: "ca", label: "Català" },
];

function Section({ title, children, note }) {
  return (
    <>
      <div className="section-head"><span>{title}</span></div>
      <div className="group">{children}</div>
      {note && <div className="group-note">{note}</div>}
    </>
  );
}

export function SettingsPage({ settings, setSettings, memory, onClearHistory, onClearMemory, user, logout, activeList, onBack }) {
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
