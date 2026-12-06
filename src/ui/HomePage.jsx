import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { PageHeader, NetStatus, FamilyToggle } from "./ListPage";
import { KINDS, KIND_ORDER } from "../kinds";

const KIND_ICON = { shopping: Icon.Cart, travel: Icon.Plane, notes: Icon.Pencil };

export function HomePage({ scope, onToggleScope, summary, onOpen, onSettings }) {
  const { t } = useTranslation();
  return (
    <div className="page">
      <PageHeader
        title={t("home.title")}
        actions={<>
          <FamilyToggle scope={scope} onToggle={onToggleScope} />
          <button className="nav-btn round" onClick={onSettings} aria-label={t("home.settings")}><Icon.Sliders /></button>
        </>}
      />
      <NetStatus scope={scope} />

      <div className="kind-cards">
        {KIND_ORDER.map((kind, i) => {
          const s = summary[kind] || { total: 0, open: 0, preview: [] };
          const Glyph = KIND_ICON[kind];
          const count = kind === "notes" ? s.total : s.open;
          const preview = kind === "notes"
            ? (s.preview[0]?.name || "")
            : s.preview.map((p) => p.name).join(", ");
          return (
            <button key={kind} className="kind-card" style={{ "--k": KINDS[kind].color, "--k-soft": KINDS[kind].soft, animationDelay: i * 60 + "ms" }} onClick={() => onOpen(kind)}>
              <span className="kind-tile" aria-hidden><Glyph /></span>
              <span className="kind-body">
                <span className="kind-top">
                  <span className="kind-name">{t(`kinds.${kind}.name`)}</span>
                  {count > 0 && <span className="kind-count">{t(`kinds.${kind}.homeCount`, { count })}</span>}
                </span>
                <span className={"kind-preview" + (preview ? "" : " muted")}>
                  {preview || t(`kinds.${kind}.homeEmpty`)}
                </span>
                {kind !== "notes" && s.total > 0 && (
                  <span className="kind-track"><i style={{ width: ((s.total - s.open) / s.total) * 100 + "%" }} /></span>
                )}
              </span>
              <Icon.Next className="kind-chevron" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
