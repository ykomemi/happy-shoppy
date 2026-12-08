import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { PageHeader, NetStatus, FamilyToggle } from "./ListPage";
import { KINDS, KIND_ORDER } from "../kinds";
import { monthTotal, fmtMoney } from "../expenses";
import { sortUpcoming } from "../birthdays";
import { cachedUpcoming, cacheIsStale, refreshCache, daysFrom } from "../holidays";

const KIND_ICON = { shopping: Icon.Cart, travel: Icon.Plane, notes: Icon.Pencil, expenses: Icon.Wallet, birthdays: Icon.Cake, holidays: Icon.Flag, ideas: Icon.Bulb };

export function HomePage({ scope, onToggleScope, summary, onOpen, onSettings, currency = "EUR" }) {
  const { t, i18n } = useTranslation();
  // Holidays card reads a small cache; refresh it quietly when old or in another language
  const [hdays, setHdays] = useState(cachedUpcoming);
  useEffect(() => {
    if (!cacheIsStale(i18n.language)) return;
    const id = setTimeout(() => refreshCache(i18n.language).then(() => setHdays(cachedUpcoming())).catch(() => {}), 1200);
    return () => clearTimeout(id);
  }, [i18n.language]);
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
          const isExp = kind === "expenses";
          const isBday = kind === "birthdays";
          const isHday = kind === "holidays";
          const spent = isExp ? monthTotal(s.rows || [], currency) : 0;
          // Birthdays: the next one(s) coming up; the chip counts today's
          const upcoming = isBday ? sortUpcoming(s.rows || []) : [];
          const todays = upcoming.filter((e) => e.days === 0).length;
          // Holidays: the next public holiday (or your own day), from the last computed list
          const nextH = isHday ? hdays[0] : null;
          const hDays = nextH ? daysFrom(nextH.date) : null;
          const count = kind === "notes" ? s.open : isExp ? (s.total ? 1 : 0) : isBday ? todays : isHday ? (hDays === 0 ? 1 : 0) : s.open;
          const countText = isExp ? t("kinds.expenses.homeCount", { amount: fmtMoney(spent, currency, i18n.language) }) : null;
          let preview = kind === "notes"
            ? String(s.preview[0]?.name || "").split("\n")[0]
            : kind === "ideas" ? String(s.preview[0]?.name || "")
            : s.preview.map((p) => p.name).join(", ");
          if (isBday) {
            const first = upcoming[0];
            const same = first ? upcoming.filter((e) => e.days === first.days).map((e) => e.item.name).join(", ") : "";
            preview = !first ? "" : first.days === 0 ? t("birthdays.homeToday", { names: same })
              : first.days === 1 ? t("birthdays.homeTomorrow", { names: same })
              : t("birthdays.homeNext", { names: same, count: first.days });
          }
          if (isHday && nextH) {
            preview = hDays === 0 ? t("birthdays.homeToday", { names: nextH.name })
              : hDays === 1 ? t("birthdays.homeTomorrow", { names: nextH.name })
              : t("birthdays.homeNext", { names: nextH.name, count: hDays });
          }
          return (
            <button key={kind} className="kind-card" style={{ "--k": KINDS[kind].color, "--k-soft": KINDS[kind].soft, animationDelay: i * 60 + "ms" }} onClick={() => onOpen(kind)}>
              <span className="kind-tile" aria-hidden><Glyph /></span>
              <span className="kind-body">
                <span className="kind-top">
                  <span className="kind-name">{t(`kinds.${kind}.name`)}</span>
                  {count > 0 && <span className="kind-count">{countText || t(`kinds.${kind}.homeCount`, { count })}</span>}
                </span>
                <span className={"kind-preview" + (preview ? "" : " muted")}>
                  {preview || t(`kinds.${kind}.homeEmpty`)}
                </span>
                {kind !== "notes" && !isExp && !isBday && !isHday && s.total > 0 && (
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
