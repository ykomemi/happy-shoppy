import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Sheet } from "./Sheet";
import { TopBar, MoreButton, SkeletonRows } from "./ListPage";
import { flagOf, countryName, tagOf, regionsOf, supportedCountries, customNext, dayKey, cachedBrief, saveBrief, briefPrompt } from "../holidays";
import { intlLocale } from "../langs";

function useHolidayText() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  return useMemo(() => {
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const wd = new Intl.DateTimeFormat(intlLocale(lang), { weekday: "long" });
    const mon = new Intl.DateTimeFormat(intlLocale(lang), { month: "short" });
    const long = new Intl.DateTimeFormat(intlLocale(lang), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    return {
      lang,
      when: (days) => (days === 0 ? t("birthdays.today") : days === 1 ? t("birthdays.tomorrow") : t("birthdays.inDays", { count: days })),
      weekday: (d) => cap(wd.format(d)),
      mon: (d) => mon.format(d).replace(".", ""),
      long: (d) => cap(long.format(d)),
      month: (d) => cap(new Intl.DateTimeFormat(intlLocale(lang), { month: "long" }).format(d)),
      // "Saturday 12" in the same month, "Saturday 2 Jan" across months
      dayOf: (d, from) => wd.format(d) + " " + d.getDate() + (from && d.getMonth() === from.getMonth() ? "" : " " + mon.format(d).replace(".", "")),
    };
  }, [lang, t]);
}

const daysUntil = (d) => { const a = new Date(); a.setHours(0, 0, 0, 0); return Math.round((d - a) / 86400000); };

// ─── row ─────────────────────────────────────────────────────────────────────
function HolidayRow({ entry, multi, onOpen }) {
  const { t } = useTranslation();
  const tx = useHolidayText();
  const days = daysUntil(entry.date);
  const start = entry.start || entry.date, end = entry.end || start;
  const multiDay = end > start;
  const ongoing = start < entry.date;
  const offDay = entry.dayOff !== false;
  const tag = offDay && !multiDay ? tagOf(start) : null;
  const meta = [
    ongoing ? t("holidays.until", { day: tx.dayOf(end, entry.date) })
      : multiDay ? t("holidays.range", { from: tx.dayOf(start, start), to: tx.dayOf(end, start) })
      : tx.weekday(start),
    tag && t(`holidays.tag.${tag}`),
    !offDay && t("holidays.notDayOff"),
  ].filter(Boolean).join(", ");
  return (
    <button type="button" className={"row hday-row" + (days === 0 ? " today" : "")} onClick={() => onOpen(entry)}>
      <span className="hday-date" aria-hidden>
        <b>{start.getDate()}</b><small>{tx.mon(start)}</small>
      </span>
      <span className="row-text">
        <div className="row-name">
          {multi && entry.countries.length > 0 && <span className="hday-flags">{entry.countries.map(flagOf).join("")}</span>}
          {entry.name}
          {entry.custom && <span className="hday-mine">{t("holidays.mine")}</span>}
        </div>
        <div className={"row-meta" + (tag === "long" || tag === "bridge" ? " hday-good" : "")}>{meta}</div>
      </span>
      <span className={"bday-when" + (days <= 7 ? " soon" : "")}>{ongoing ? t("holidays.now") : tx.when(days)}</span>
    </button>
  );
}

// ─── page ────────────────────────────────────────────────────────────────────
export function HolidaysPage({ places, entries, loading, onBack, onMore, onOpen, onSetup }) {
  const { t } = useTranslation();
  const tx = useHolidayText();
  const multi = new Set(places.map((p) => p.country)).size > 1;
  const groups = useMemo(() => {
    const now = new Date();
    const out = [];
    for (const e of entries) {
      const days = daysUntil(e.date);
      const key = days === 0 ? "today" : `${e.date.getFullYear()}-${e.date.getMonth()}`;
      const label = days === 0 ? t("birthdays.todaySection")
        : e.date.getMonth() === now.getMonth() && e.date.getFullYear() === now.getFullYear() ? t("birthdays.thisMonth")
        : tx.month(e.date) + (e.date.getFullYear() !== now.getFullYear() ? " " + e.date.getFullYear() : "");
      const g = out[out.length - 1];
      if (g && g.key === key) g.entries.push(e); else out.push({ key, label, entries: [e] });
    }
    return out;
  }, [entries, t, tx]);

  return (
    <div className="page">
      <TopBar title={t("kinds.holidays.name")} onBack={onBack} actions={places.length ? <MoreButton onClick={onMore} /> : null} />
      {!places.length ? (
        <PlacePicker initial={[]} onDone={onSetup} setup />
      ) : loading ? <SkeletonRows /> : groups.length === 0 ? (
        <div className="empty">
          <div className="big">🎉</div>
          <h2>{t("kinds.holidays.emptyMyTitle")}</h2>
          <p>{t("kinds.holidays.emptyMySub")}</p>
        </div>
      ) : groups.map((g) => (
        <div key={g.key}>
          <div className={"section-head" + (g.key === "today" ? " hl" : "")}><span>{g.label}</span></div>
          <div className="group">
            {g.entries.map((e) => <HolidayRow key={e.key} entry={e} multi={multi} onOpen={onOpen} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── countries & regions ─────────────────────────────────────────────────────
// Pick one or more countries; each can narrow to a region and (where the data
// has them) a city, which adds local days like La Mercè in Barcelona.
function PlaceRow({ place, onChange, onRemove }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  const [states, setStates] = useState([]);
  const [regions, setRegions] = useState([]);
  useEffect(() => { let on = true; regionsOf(place.country, null, lang).then((s) => on && setStates(s)); return () => { on = false; }; }, [place.country, lang]);
  useEffect(() => {
    let on = true;
    if (place.state) regionsOf(place.country, place.state, lang).then((r) => on && setRegions(r)); else setRegions([]);
    return () => { on = false; };
  }, [place.country, place.state, lang]);
  return (
    <div className="place">
      <div className="place-head">
        <span className="place-flag" aria-hidden>{flagOf(place.country)}</span>
        <span className="place-name">{countryName(place.country, lang)}</span>
        <button type="button" className="place-x" onClick={onRemove} aria-label={t("holidays.removeCountry", { name: countryName(place.country, lang) })}><Icon.X /></button>
      </div>
      {states.length > 0 && (
        <select className="f-input" value={place.state || ""} aria-label={t("holidays.region")}
          onChange={(e) => onChange({ country: place.country, state: e.target.value || undefined })}>
          <option value="">{t("holidays.wholeCountry")}</option>
          {states.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
        </select>
      )}
      {regions.length > 0 && (
        <select className="f-input" value={place.region || ""} aria-label={t("holidays.city")}
          onChange={(e) => onChange({ ...place, region: e.target.value || undefined })}>
          <option value="">{t("holidays.wholeRegion")}</option>
          {regions.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
        </select>
      )}
    </div>
  );
}

export function PlacePicker({ initial, initialOpts = { observances: false }, onDone, onCancel, setup }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  const [places, setPlaces] = useState(initial);
  const [observances, setObservances] = useState(!!initialOpts.observances);
  const [countries, setCountries] = useState([]);
  const [q, setQ] = useState("");
  const searchRef = useRef();
  useEffect(() => { supportedCountries(lang).then(setCountries); }, [lang]);
  const chosen = new Set(places.map((p) => p.country));
  const norm = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  // The phone's own country first (es-ES → Spain), then A–Z
  const home = (navigator.language || "").split("-")[1]?.toUpperCase();
  const matches = countries
    .filter((c) => !chosen.has(c.code) && (!q || norm(c.name).includes(norm(q)) || c.code.toLowerCase() === q.toLowerCase()))
    .sort((a, b) => (b.code === home) - (a.code === home));
  // Once a country is picked, the list only shows while searching, so the button stays in view
  const showList = q || places.length === 0;

  return (
    <div className={"place-picker" + (setup ? " setup" : "")}>
      {setup && (
        <div className="place-intro">
          <div className="big">🎉</div>
          <h2>{t("holidays.setupTitle")}</h2>
          <p>{t("holidays.setupSub")}</p>
        </div>
      )}
      {places.length > 0 && (
        <div className="places">
          {places.map((p, i) => (
            <PlaceRow key={p.country} place={p}
              onChange={(np) => setPlaces(places.map((x, j) => (j === i ? np : x)))}
              onRemove={() => setPlaces(places.filter((_, j) => j !== i))} />
          ))}
        </div>
      )}
      <label className="f-label">
        <span className="f-head">{places.length ? t("holidays.addAnother") : t("holidays.pickCountry")}</span>
        <input ref={searchRef} className="f-input" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder={t("holidays.searchCountry")} autoComplete="off" />
      </label>
      {showList && <div className="country-list" role="listbox" aria-label={t("holidays.pickCountry")}>
        {countries.length === 0 ? <SkeletonRows /> : matches.slice(0, q ? 40 : 6).map((c) => (
          <button type="button" role="option" aria-selected="false" key={c.code} className="country-opt"
            onClick={() => { setPlaces([...places, { country: c.code }]); setQ(""); }}>
            <span aria-hidden>{flagOf(c.code)}</span>{c.name}
          </button>
        ))}
      </div>}
      {places.length > 0 && (
        <label className="switch-row obs-row">
          <span>{t("holidays.observances")}<small>{t("holidays.observancesSub")}</small></span>
          <input type="checkbox" className="switch" checked={observances} onChange={(e) => setObservances(e.target.checked)} />
        </label>
      )}
      <div className="sheet-actions picker-actions">
        <button type="button" className="btn primary" disabled={!places.length} onClick={() => onDone(places, { observances })}>
          {setup ? t("holidays.show") : t("expenses.save")}
        </button>
        {onCancel && <button type="button" className="btn plain" onClick={onCancel}>{t("settings.cancel")}</button>}
      </div>
      <p className="data-credit">{t("holidays.credit")}</p>
    </div>
  );
}

export function PlacesSheet({ places, opts, onClose, onSave }) {
  const { t } = useTranslation();
  return (
    <Sheet onClose={onClose} label={t("holidays.places")}>
      {(close) => (
        <>
          <div className="form-head"><h3>{t("holidays.places")}</h3></div>
          <PlacePicker initial={places} initialOpts={opts} onDone={(p, o) => close(() => onSave(p, o))} onCancel={() => close()} />
        </>
      )}
    </Sheet>
  );
}

// ─── detail ──────────────────────────────────────────────────────────────────
// One or two lines about the holiday: from the phone if we have it, otherwise asked once
function HolidayBrief({ entry, ask }) {
  const { t } = useTranslation();
  const tx = useHolidayText();
  const [text, setText] = useState(() => (entry.custom ? null : cachedBrief(entry, tx.lang)));
  const [state, setState] = useState(text ? "ready" : entry.custom || !ask ? "none" : "loading");
  useEffect(() => {
    if (state !== "loading") return;
    let alive = true;
    const names = entry.countries.map((c) => countryName(c, "en")).join(", ");
    ask(briefPrompt(entry, tx.lang, names), 120, "low")
      .then((out) => {
        const clean = String(out || "").replace(/^["'\s]+|["'\s]+$/g, "").replace(/\*\*/g, "");
        if (!alive) return;
        if (!clean || clean === "?" || clean.length > 400) { setState("none"); return; }
        saveBrief(entry, tx.lang, clean); setText(clean); setState("ready");
      })
      .catch(() => alive && setState("none"));
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (state === "none") return null;
  return (
    <p className={"hday-brief" + (state === "loading" ? " loading" : "")} aria-busy={state === "loading"} aria-label={state === "loading" ? t("holidays.briefLoading") : undefined}>
      {state === "loading" ? <><span /><span /></> : text}
    </p>
  );
}

export function HolidayDetail({ entry, places, onClose, onCalendar, onEdit, onDelete, onAsk }) {
  const { t } = useTranslation();
  const tx = useHolidayText();
  const days = daysUntil(entry.date);
  const start = entry.start || entry.date, end = entry.end || start;
  const offDay = entry.dayOff !== false;
  const tag = offDay && end <= start ? tagOf(start) : null;
  const where = entry.custom ? t("holidays.mine")
    : places.filter((p) => entry.countries.includes(p.country)).map((p) => flagOf(p.country) + " " + countryName(p.country, tx.lang)).join(", ");
  const rows = [
    [t("holidays.date"), end > start ? tx.long(start) + " – " + tx.long(end) : tx.long(start)],
    entry.custom ? null : [t("holidays.dayOffRow"), offDay ? t("holidays.dayOffYes") : t("holidays.notDayOffLong")],
    [t("holidays.where"), where],
    tag ? [t("holidays.weekend"), t(`holidays.tagLong.${tag}`)] : null,
    entry.custom ? [t("holidays.repeats"), entry.item.hday_yearly ? t("holidays.everyYear") : t("holidays.once")] : null,
  ].filter(Boolean);
  return (
    <Sheet onClose={onClose} label={entry.name}>
      {(close) => (
        <>
          <div className="exp-hero">
            <span className="hday-date big" aria-hidden><b>{start.getDate()}</b><small>{tx.mon(start)}</small></span>
            <div className="bday-hero-name">{entry.name}</div>
            <div className="bday-hero-line">{start < entry.date ? t("holidays.until", { day: tx.dayOf(end, entry.date) }) : tx.when(days)}</div>
          </div>
          <HolidayBrief entry={entry} ask={onAsk} />
          <div className="detail-list">
            {rows.map(([k, v]) => <div className="detail-row" key={k}><span>{k}</span><span>{v}</span></div>)}
          </div>
          <div className="sheet-actions" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={() => onCalendar(entry)}><Icon.Calendar style={{ width: 19, height: 19 }} />{t("birthdays.addToCalendar")}</button>
            {entry.custom && <>
              <button className="btn plain" onClick={() => close(() => onEdit(entry.item))}><Icon.Pencil style={{ width: 19, height: 19 }} />{t("expenses.edit")}</button>
              <button className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(() => onDelete(entry.item.id))}>
                <Icon.Trash style={{ width: 19, height: 19 }} />{t("holidays.delete")}
              </button>
            </>}
          </div>
        </>
      )}
    </Sheet>
  );
}

// ─── your own day (a city holiday, a school break day…) ──────────────────────
export function DayEditor({ draft, onClose, onSave, onDelete }) {
  const { t } = useTranslation();
  const [name, setName] = useState(draft.name || "");
  const [date, setDate] = useState(draft.hday_date || "");
  const [yearly, setYearly] = useState(draft.id ? !!draft.hday_yearly : true);
  const nameRef = useRef();
  useEffect(() => { if (!draft.name) setTimeout(() => nameRef.current?.focus(), 350); }, []);
  const missing = [];
  if (!name.trim()) missing.push(t("birthdays.name"));
  if (!date) missing.push(t("holidays.date"));
  const isNew = !draft.id;
  const past = date && !yearly && !customNext({ hday_date: date, hday_yearly: false });
  const title = isNew ? t("holidays.newTitle") : t("holidays.editTitle");
  return (
    <Sheet onClose={onClose} label={title}>
      {(close) => (
        <form className="exp-form" onSubmit={(e) => { e.preventDefault(); if (!missing.length) close(() => onSave({ id: draft.id, name: name.trim(), hday_date: date, hday_yearly: yearly })); }}>
          <div className="form-head"><h3>{title}</h3></div>
          <label className="f-label"><span className="f-head">{t("birthdays.name")} <span className="req">*</span></span>
            <input ref={nameRef} className="f-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("holidays.namePlaceholder")} aria-required="true" autoComplete="off" />
          </label>
          <label className="f-label"><span className="f-head">{t("holidays.date")} <span className="req">*</span></span>
            <input className="f-input" type="date" value={date} min={yearly ? undefined : dayKey(new Date())} onChange={(e) => setDate(e.target.value)} aria-required="true" />
          </label>
          <label className="switch-row">
            <span>{t("holidays.everyYear")}</span>
            <input type="checkbox" className="switch" checked={yearly} onChange={(e) => setYearly(e.target.checked)} />
          </label>
          {missing.length > 0 && <div className="form-hint">{t("expenses.required", { fields: missing.join(", ") })}</div>}
          {!missing.length && past && <div className="form-hint">{t("holidays.pastHint")}</div>}
          <div className="sheet-actions" style={{ marginTop: 6 }}>
            <button type="submit" className="btn primary" disabled={missing.length > 0}>{isNew ? t("holidays.add") : t("expenses.save")}</button>
            {isNew
              ? <button type="button" className="btn plain" onClick={() => close()}>{t("settings.cancel")}</button>
              : <button type="button" className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(() => onDelete(draft.id))}><Icon.Trash style={{ width: 19, height: 19 }} />{t("holidays.delete")}</button>}
          </div>
        </form>
      )}
    </Sheet>
  );
}
