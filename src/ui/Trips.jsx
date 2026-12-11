import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Sheet } from "./Sheet";
import { useSwipeNav } from "./useSwipeNav";
import { tripWeather, searchPlaces, emojiOf, ymd } from "../weather";
import { flagOf, tripDates, tripWhen, essentialsFor } from "../trips";

// ─── the card on top of a trip's list ───────────────────────────────────────
export function useTripWeather(trip) {
  const [w, setW] = useState(null);
  useEffect(() => {
    setW(null);
    if (trip?.lat == null || !trip?.start_date) return;
    let alive = true;
    tripWeather(trip).then((r) => { if (alive) setW(r); }).catch(() => { /* offline: no weather line */ });
    return () => { alive = false; };
  }, [trip?.id, trip?.lat, trip?.lon, trip?.start_date, trip?.end_date]);
  return w;
}

export function TripCard({ trip, index, count, onPrev, onNext, items, done, onEdit, onAddDestination, onNewList }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  const weather = useTripWeather(trip);
  const canBack = index > 0, canFwd = index < count - 1;
  const { dx, enter, setEnter, handlers, back, fwd } = useSwipeNav({ enabled: count > 1, canBack, canFwd, onBack: onPrev, onFwd: onNext });
  const total = items.length;
  const complete = total > 0 && done.length === total;
  const when = tripWhen(trip);
  const dates = tripDates(trip, lang);

  return (
    <div className={"trip-card" + (count > 1 ? " swipeable" : "") + (dx ? " dragging" : "") + (complete ? " complete" : "")}
      aria-live="polite" {...handlers} style={dx ? { transform: `translateX(${dx}px)` } : undefined} data-testid="trip-card">
      {trip && (
        <button type="button" className="trip-edit" onClick={onEdit} aria-label={t("trips.editTrip")}><Icon.Pencil /></button>
      )}
      <div key={trip?.id || "none"} className={"spend-body " + enter} onAnimationEnd={() => setEnter("")}>
        {count > 1 && (
          <div className="month-nav trip-nav">
            <button type="button" className="month-step" onClick={back} disabled={!canBack} aria-label={t("trips.prev")}><Icon.Back /></button>
            <span className="trip-dots" role="img" aria-label={t("trips.pageOf", { n: index + 1, total: count })}>
              {Array.from({ length: count }, (_, i) => <i key={i} className={i === index ? "on" : ""} />)}
            </span>
            <button type="button" className="month-step" onClick={fwd} disabled={!canFwd} aria-label={t("trips.next")}><Icon.Next /></button>
          </div>
        )}
        {trip ? (
          <>
            <h2 className="trip-place"><span className="trip-flag" aria-hidden>{flagOf(trip.country_code)}</span>{trip.destination || t("trips.untitled")}</h2>
            {(dates || when) && (
              <div className="trip-when">
                {dates && <span>{dates}</span>}
                {when && <span className={"trip-chip " + when.key}>{t("trips.when." + when.key, { count: when.n })}</span>}
              </div>
            )}
            {weather && (
              <div className="trip-weather" data-testid="trip-weather">
                <span className="trip-wx" aria-hidden>{emojiOf(weather.code)}</span>
                <span className="trip-temp">{weather.min}° – {weather.max}°</span>
                <span>{weather.rainDays ? t("trips.rainy", { count: weather.rainDays }) : t("trips.dry")}</span>
                <span className="trip-src">{t("trips.wx." + weather.kind)}</span>
              </div>
            )}
          </>
        ) : (
          <>
            <h2 className="trip-place"><span className="trip-flag" aria-hidden>🧳</span>{t("trips.untitled")}</h2>
            <button type="button" className="month-today trip-add-dest" onClick={onAddDestination}>{t("trips.addDestination")}</button>
          </>
        )}
        {total > 0 && (
          <>
            <div className="track"><div style={{ width: (done.length / total) * 100 + "%" }} /></div>
            <div className="trip-progress">
              {complete ? <span className="trip-done">{t("kinds.travel.allDone")}</span>
                : <span><span className="num">{done.length}</span> {t("kinds.travel.progress", { total })}</span>}
              {complete && onNewList && !trip && (
                <button className="basket-new" onClick={onNewList}><Icon.Restore style={{ transform: "scaleX(-1)" }} />{t("list.startNew")}</button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── new / edit trip ─────────────────────────────────────────────────────────
export function TripSheet({ trip, onClose, onSave, onDelete }) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language || "en").slice(0, 2);
  const isNew = !trip?.id;
  const [dest, setDest] = useState(trip?.destination || "");
  const [place, setPlace] = useState(trip?.lat != null ? { lat: trip.lat, lon: trip.lon, country_code: trip.country_code } : null);
  const [start, setStart] = useState(trip?.start_date || "");
  const [end, setEnd] = useState(trip?.end_date || "");
  const [note, setNote] = useState(trip?.note || "");
  const [hits, setHits] = useState([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const typed = useRef(false);
  const destRef = useRef();

  useEffect(() => { if (isNew) setTimeout(() => destRef.current?.focus(), 350); }, []);
  // look the place up while typing (after a short pause)
  useEffect(() => {
    if (!typed.current) return;
    const q = dest.trim();
    if (q.length < 2) { setHits([]); return; }
    setSearching(true);
    const id = setTimeout(() => {
      searchPlaces(q, lang).then((r) => { setHits(r); setOpen(true); }).catch(() => setHits([])).finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(id);
  }, [dest]);

  const datesOk = !start || !end || end >= start;
  const valid = dest.trim().length > 0 && datesOk;

  function pick(p) {
    typed.current = false;
    setDest(p.name); setPlace(p); setHits([]); setOpen(false);
  }
  function save(close) {
    if (!valid) return;
    close(() => onSave({
      destination: dest.trim().slice(0, 120),
      country_code: place?.country_code || null, lat: place?.lat ?? null, lon: place?.lon ?? null,
      start_date: start || null, end_date: end || (start || null), note: note.trim().slice(0, 500) || null,
    }));
  }
  const title = isNew ? t("trips.newTrip") : t("trips.editTrip");

  return (
    <Sheet onClose={onClose} label={title}>
      {(close) => (
        <form className="exp-form" onSubmit={(e) => { e.preventDefault(); save(close); }}>
          <div className="form-head"><h3>{title}</h3></div>
          <label className="f-label"><span className="f-head">{t("trips.destination")} <span className="req">*</span></span>
            <input ref={destRef} className="f-input" value={dest} autoComplete="off" aria-required="true"
              placeholder={t("trips.destinationPh")} role="combobox" aria-expanded={open && hits.length > 0} aria-controls="trip-places"
              onChange={(e) => { typed.current = true; setDest(e.target.value); setPlace(null); }} />
          </label>
          {open && hits.length > 0 && (
            <div className="trip-hits" id="trip-places" role="listbox">
              {hits.map((p, i) => (
                <button type="button" role="option" aria-selected="false" key={i} className="trip-hit" onClick={() => pick(p)}>
                  <span aria-hidden>{flagOf(p.country_code)}</span>
                  <span className="row-text"><span className="row-name">{p.name}</span><span className="trip-hit-sub">{[p.region, p.country].filter(Boolean).join(", ")}</span></span>
                </button>
              ))}
            </div>
          )}
          {searching && <div className="form-hint">{t("trips.searching")}</div>}
          {!searching && typed.current && dest.trim().length >= 2 && !place && open && hits.length === 0 && <div className="form-hint">{t("trips.noPlace")}</div>}

          <div className="trip-dates">
            <label className="f-label"><span className="f-head">{t("trips.from")}</span>
              <input type="date" className="f-input" value={start} min={isNew ? ymd(new Date()) : undefined}
                onChange={(e) => { setStart(e.target.value); if (!end || end < e.target.value) setEnd(e.target.value); }} />
            </label>
            <label className="f-label"><span className="f-head">{t("trips.to")}</span>
              <input type="date" className="f-input" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
          <label className="f-label"><span className="f-head">{t("trips.plan")} <span className="opt">{t("expenses.optional")}</span></span>
            <input className="f-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("trips.planPh")} maxLength={500} />
          </label>
          {!datesOk && <div className="form-hint">{t("trips.badDates")}</div>}
          <div className="sheet-actions" style={{ marginTop: 6 }}>
            <button type="submit" className="btn primary" disabled={!valid}>{isNew ? t("trips.create") : t("expenses.save")}</button>
            {isNew || !onDelete
              ? <button type="button" className="btn plain" onClick={() => close()}>{t("settings.cancel")}</button>
              : <button type="button" className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(onDelete)}><Icon.Trash style={{ width: 19, height: 19 }} />{t("trips.deleteTrip")}</button>}
          </div>
        </form>
      )}
    </Sheet>
  );
}

// ─── Luna's packing list for a trip ─────────────────────────────────────────
// Essentials are ready at once; Luna's destination-specific picks follow.
export function TripPlanSheet({ trip, have, onClose, onAsk, onAdd }) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language || "en").slice(0, 2);
  const has = new Set(have.map((n) => n.toLowerCase()));
  const [essentials] = useState(() => essentialsFor(lang).filter((n) => !has.has(n.toLowerCase())).map((name) => ({ name })));
  const [extra, setExtra] = useState(null);   // null = Luna still thinking
  const [err, setErr] = useState(false);
  const [off, setOff] = useState(() => new Set()); // unticked names

  useEffect(() => {
    let alive = true;
    onAsk(trip).then((r) => { if (alive) setExtra(r.filter((x) => !has.has(x.name.toLowerCase()) && !essentials.some((e) => e.name.toLowerCase() === x.name.toLowerCase()))); })
      .catch(() => { if (alive) { setErr(true); setExtra([]); } });
    return () => { alive = false; };
  }, []);

  const all = [...essentials, ...(extra || [])];
  const picked = all.filter((x) => !off.has(x.name));
  const flip = (name) => setOff((s) => { const n = new Set(s); n.has(name) ? n.delete(name) : n.add(name); return n; });
  const row = (x) => {
    const on = !off.has(x.name);
    return (
      <button key={x.name} type="button" role="checkbox" aria-checked={on} className={"plan-step" + (on ? " on" : "")} onClick={() => flip(x.name)}>
        <span className={"check" + (on ? " on" : "")} aria-hidden><Icon.Check /></span>
        <span className="row-text">
          <div className="row-name">{x.emoji ? <span aria-hidden>{x.emoji} </span> : null}{x.name}</div>
          {x.why && <div className="note-desc">{x.why}</div>}
        </span>
      </button>
    );
  };

  return (
    <Sheet onClose={onClose} label={t("trips.suggestTitle")}>
      {(close) => (
        <>
          <div className="form-head"><h3>✨ {t("trips.suggestTitle")}</h3></div>
          <p className="plan-sub">{t("trips.suggestSub", { place: trip.destination })}</p>
          {extra === null && <div className="plan-busy" role="status"><span className="spinner" aria-hidden />{t("trips.thinking")}</div>}
          {err && <div className="form-hint" role="alert">{t("trips.lunaFailed")}</div>}
          {extra && extra.length > 0 && (
            <>
              <div className="trip-group-head">{t("trips.forThisTrip")}</div>
              <div className="plan-steps" data-testid="trip-extra">{extra.map(row)}</div>
            </>
          )}
          {essentials.length > 0 && (
            <>
              <div className="trip-group-head">{t("trips.essentials")}</div>
              <div className="plan-steps" data-testid="trip-essentials">{essentials.map(row)}</div>
            </>
          )}
          <div className="sheet-actions" style={{ marginTop: 12 }}>
            <button className="btn primary" disabled={!picked.length} onClick={() => close(() => onAdd(trip, picked))}>
              {t("trips.add", { count: picked.length })}
            </button>
            <button className="btn plain" onClick={() => close()}>{t("trips.skip")}</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
