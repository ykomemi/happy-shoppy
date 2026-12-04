import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Segmented } from "./Segmented";
import { THEMES, THEME_ORDER } from "../theme";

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

export function SettingsPage({ settings, setSettings, history, memory, onClearHistory, onClearMemory, user, logout, activeList }) {
  const { t } = useTranslation();
  const name = user?.user_metadata?.full_name || user?.email || "";
  const avatar = user?.user_metadata?.avatar_url;

  return (
    <div className="page">
      <header className="page-header">
        <div className="title-row"><h1 className="large-title">{t("settings.title")}</h1></div>
      </header>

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
                  <i style={{ background: th.accent }} />
                  <i style={{ background: th.accent2 }} />
                  <i style={{ background: th.tag }} />
                  <i style={{ background: th.bg }} />
                </div>
                <div className="sw-name">{t("themeNames." + key)}{on && <Icon.Check />}</div>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title={t("settings.language")}>
        <div className="seg-cell">
          <Segmented value={settings.language} onChange={(v) => setSettings((s) => ({ ...s, language: v }))} options={LANGUAGES} />
        </div>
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
        <button className={"cell destructive" + (history.length ? "" : " disabled")} onClick={onClearHistory}>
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
