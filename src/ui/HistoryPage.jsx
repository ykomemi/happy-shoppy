import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";

const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);

export function HistoryPage({ history, restoreList }) {
  const { t } = useTranslation();
  const [expandedId, setExpandedId] = useState(null);

  return (
    <div className="page">
      <header className="page-header">
        <div className="title-row"><h1 className="large-title">{t("history.title")}</h1></div>
      </header>

      {history.length === 0 ? (
        <div className="empty">
          <div className="big">🧾</div>
          <h2>{t("history.empty")}</h2>
          <p>{t("history.emptySub")}</p>
        </div>
      ) : (
        <div className="group" style={{ marginTop: 12 }}>
          {history.map((entry) => {
            const items = entry.items || [];
            const open = expandedId === entry.id;
            const shown = items.slice(0, 7);
            const extra = items.length - shown.length;
            return (
              <div className="hist" key={entry.id}>
                <div className="hist-top">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="hist-date">{entry.date}</div>
                    <div className="hist-sub">
                      {t("history.items", { count: items.length })}
                      {entry.saved_by && entry.saved_by !== "Someone" ? ", " + lowerFirst(t("history.savedBy", { name: entry.saved_by.split(" ")[0] })) : ""}
                    </div>
                  </div>
                  <button className="pill" onClick={() => restoreList(entry)}>
                    <Icon.Restore />{t("history.restore")}
                  </button>
                </div>
                <button
                  className="stack"
                  onClick={() => setExpandedId(open ? null : entry.id)}
                  aria-expanded={open}
                  aria-label={open ? t("history.hide") : t("history.showAll")}
                  style={{ width: "100%" }}
                >
                  {shown.map((it, i) => <span key={i} className="e" style={{ zIndex: 10 - i }}>{it.emoji || "🛒"}</span>)}
                  <span className="more">{open ? t("history.hide") : (extra > 0 ? t("history.more", { count: extra }) : t("history.showAll"))}</span>
                </button>
                {open && (
                  <div className="hist-items">
                    {items.map((it, i) => (
                      <div key={i}>
                        <span>{it.emoji || "🛒"}</span>
                        <span>{it.name}</span>
                        {it.qty && <span className="tag">{it.qty}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
