import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { appLang } from "../langs";
import { useRef, useEffect } from "react";

// The assistants' faces: drawn illustrations. Their expression follows the conversation:
// they blink, the ring breathes while listening, and the mouth moves while they talk.
const FACES = {
  lola: <>
  <defs>
    <clipPath id="lolaClip"><circle cx="32" cy="32" r="32"/></clipPath>
    <radialGradient id="lolaBg" cx="50%" cy="35%" r="75%"><stop offset="0" stopColor="#FFF1DF"/><stop offset="1" stopColor="#FFD3A8"/></radialGradient>
    <linearGradient id="lolaHair" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7A4330"/><stop offset="1" stopColor="#5A2E20"/></linearGradient>
  </defs>
  <g clipPath="url(#lolaClip)">
    <circle cx="32" cy="32" r="32" fill="url(#lolaBg)"/>
    {/* hair behind: soft waves to the shoulders */}
    <path d="M13 30 C12 14 22 7 32 7 C43 7 52 14 51 30 C51 40 54 46 56 52 L49 56 C46 50 45 44 45 38 L19 38 C19 44 18 50 15 56 L8 52 C10 46 13 40 13 30 Z" fill="url(#lolaHair)"/>
    {/* shoulders, coral top */}
    <path d="M10 64 C11 54 19 49 32 49 C45 49 53 54 54 64 Z" fill="#F2704E"/>
    <path d="M25 49.5 C27 53 37 53 39 49.5" fill="#E85F3F"/>
    {/* neck */}
    <path d="M27 41 L27 50 C29 52.5 35 52.5 37 50 L37 41 Z" fill="#EDB48C"/>
    {/* face */}
    <ellipse cx="32" cy="31" rx="13" ry="15" fill="#F7CDA8"/>
    {/* ears + earrings */}
    <ellipse cx="19.3" cy="32.5" rx="2" ry="3" fill="#F2BF97"/>
    <ellipse cx="44.7" cy="32.5" rx="2" ry="3" fill="#F2BF97"/>
    <circle cx="19.4" cy="36.6" r="1.4" fill="#F4C24E"/>
    <circle cx="44.6" cy="36.6" r="1.4" fill="#F4C24E"/>
    {/* hair front: side-swept fringe */}
    <path d="M18.5 27 C18 16 25 11.5 33 11.5 C41 11.5 46.5 16.5 45.5 27 C43 21 38.5 18 33 17.5 C30 21 24.5 24.5 18.5 27 Z" fill="url(#lolaHair)"/>
    <path d="M24 19 C28 17 31 16.5 34 17" stroke="#93563F" strokeWidth="1" fill="none" strokeLinecap="round" opacity=".7"/>
    {/* brows */}
    <path d="M23.5 25.3 Q26.5 23.6 29 25" stroke="#5A2E20" strokeWidth="1.3" fill="none" strokeLinecap="round"/>
    <path d="M35 25 Q37.5 23.6 40.5 25.3" stroke="#5A2E20" strokeWidth="1.3" fill="none" strokeLinecap="round"/>
    {/* eyes */}
    <g className="lola-eyes">
      <ellipse cx="26.4" cy="29.6" rx="1.9" ry="2.3" fill="#3B2216"/>
      <ellipse cx="37.6" cy="29.6" rx="1.9" ry="2.3" fill="#3B2216"/>
      <circle cx="27" cy="28.8" r=".6" fill="#fff"/>
      <circle cx="38.2" cy="28.8" r=".6" fill="#fff"/>
    </g>
    {/* nose */}
    <path d="M31.6 31.5 Q30.6 34.4 32.4 34.8" stroke="#D99A74" strokeWidth="1.1" fill="none" strokeLinecap="round"/>
    {/* cheeks */}
    <ellipse cx="23.6" cy="35" rx="2.8" ry="1.7" fill="#FF8A80" opacity=".35"/>
    <ellipse cx="40.4" cy="35" rx="2.8" ry="1.7" fill="#FF8A80" opacity=".35"/>
    {/* smile (resting) and an open mouth for talking: the app shows one at a time */}
    <g className="lola-mouth" transform="translate(32 38.4) scale(1.3) translate(-32 -38.4)">
      <path d="M27.2 36.8 Q32 42.6 36.8 36.8 Q32 38.4 27.2 36.8 Z" fill="#9E3428"/>
      <path d="M28.4 37.4 Q32 38.6 35.6 37.4 L35.1 38.4 Q32 39.3 28.9 38.4 Z" fill="#fff"/>
      <path d="M29.6 40.2 Q32 41.6 34.4 40.2 Q32 40.6 29.6 40.2 Z" fill="#E86A5C"/>
    </g>
    <ellipse className="lola-mouth-open" cx="32" cy="38.8" rx="3" ry="2.2" fill="#9E3428"/>
  </g>
</>,
  butler: <>
  <defs>
    <clipPath id="hgClip"><circle cx="32" cy="32" r="32"/></clipPath>
    <radialGradient id="hgBg" cx="50%" cy="35%" r="75%"><stop offset="0" stopColor="#EEF0F5"/><stop offset="1" stopColor="#C9D0DE"/></radialGradient>
    <linearGradient id="hgHair" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8E8C88"/><stop offset="1" stopColor="#5F5D59"/></linearGradient>
  </defs>
  <g clipPath="url(#hgClip)">
    <circle cx="32" cy="32" r="32" fill="url(#hgBg)"/>
    <g transform="translate(32 31) scale(1.22) translate(-32 -31)">
    {/* tailcoat, waistcoat, wing collar, bow tie */}
    <path d="M8 64 C9 54 18 49 32 49 C46 49 55 54 56 64 Z" fill="#23242B"/>
    <path d="M24 49.6 L32 64 L40 49.6 C37 49 27 49 24 49.6 Z" fill="#F7F7F5"/>
    <path d="M28.6 55 L32 64 L35.4 55 Z" fill="#5C2433"/>
    <path d="M27 49.2 L32 52.4 L37 49.2 L36 53.6 L32 52.8 L28 53.6 Z" fill="#fff" stroke="#D9D9D6" strokeWidth=".5"/>
    <path d="M28.6 52 L32 53.4 L35.4 52 L35.4 55.2 L32 53.9 L28.6 55.2 Z" fill="#111216"/>
    <circle cx="32" cy="53.6" r=".9" fill="#2C2D33"/>
    {/* neck */}
    <path d="M27.5 42 L27.5 50 C29 51.4 35 51.4 36.5 50 L36.5 42 Z" fill="#E6AE8C"/>
    {/* head */}
    <ellipse cx="32" cy="31" rx="12.6" ry="14.6" fill="#F2C4A2"/>
    {/* ears */}
    <ellipse cx="19.4" cy="32" rx="2.3" ry="3.4" fill="#EAB592"/>
    <ellipse cx="44.6" cy="32" rx="2.3" ry="3.4" fill="#EAB592"/>
    {/* grey hair: neat, receding, short at the sides */}
    <path d="M19.2 30 C18 20.5 20.8 15 25.4 13.2 C28.8 11.9 35.2 11.9 38.6 13.2 C43.2 15 46 20.5 44.8 30 C44 26 43.2 23.8 41.8 22.6 C41.6 19.2 39.4 17.4 36.6 17.2 C33.4 17 30.6 17 27.4 17.2 C24.6 17.4 22.4 19.2 22.2 22.6 C20.8 23.8 20 26 19.2 30 Z" fill="url(#hgHair)"/>
    <path d="M27 17.9 C30 16.8 34 16.8 37 17.9" stroke="#B8B6B1" strokeWidth=".9" fill="none" strokeLinecap="round"/>
    {/* forehead lines */}
    <path d="M27 21.6 Q32 20.6 37 21.6" stroke="#E0A988" strokeWidth=".7" fill="none" strokeLinecap="round"/>
    {/* brows: full, grey */}
    <path d="M22.6 25.4 Q26.2 23.2 29.4 24.8" stroke="#6E6B66" strokeWidth="1.9" fill="none" strokeLinecap="round"/>
    <path d="M34.6 24.8 Q37.8 23.2 41.4 25.4" stroke="#6E6B66" strokeWidth="1.9" fill="none" strokeLinecap="round"/>
    {/* eyes, kind, with smile lines */}
    <g className="lola-eyes">
      <ellipse cx="26.4" cy="29.4" rx="1.7" ry="1.9" fill="#2F2A26"/>
      <ellipse cx="37.6" cy="29.4" rx="1.7" ry="1.9" fill="#2F2A26"/>
      <circle cx="26.9" cy="28.8" r=".5" fill="#fff"/>
      <circle cx="38.1" cy="28.8" r=".5" fill="#fff"/>
    </g>
    <path d="M23.6 30.2 L22.4 30.9 M23.8 31.3 L22.7 32.3" stroke="#D99B7B" strokeWidth=".7" strokeLinecap="round"/>
    <path d="M40.4 30.2 L41.6 30.9 M40.2 31.3 L41.3 32.3" stroke="#D99B7B" strokeWidth=".7" strokeLinecap="round"/>
    {/* nose */}
    <path d="M31.4 30.6 Q30 35 32.6 35.4" stroke="#D18D6A" strokeWidth="1.2" fill="none" strokeLinecap="round"/>
    {/* neat grey moustache */}
    <path d="M27.4 37.6 C29 36 31 36.2 32 37 C33 36.2 35 36 36.6 37.6 C35 38 33.4 38.2 32 37.8 C30.6 38.2 29 38 27.4 37.6 Z" fill="#8A8782"/>
    {/* smile / talking */}
    <g className="lola-mouth"><path d="M28.8 39.5 Q32 42.2 35.2 39.5" stroke="#9E4A3A" strokeWidth="1.3" fill="none" strokeLinecap="round"/></g>
    <ellipse className="lola-mouth-open" cx="32" cy="40.2" rx="2.4" ry="1.6" fill="#7E3326"/>
    {/* cheeks */}
    <ellipse cx="23.4" cy="35" rx="2.6" ry="1.5" fill="#F08F7E" opacity=".28"/>
    <ellipse cx="40.6" cy="35" rx="2.6" ry="1.5" fill="#F08F7E" opacity=".28"/>
    </g>
  </g>
</>,
};
export const ASSISTANTS = { lola: "Lola", butler: "Arthur" }; // ids are fixed; names are what people see
// In Hebrew and Arabic the names are written in their own script
const LOCAL_NAMES = { he: { lola: "לולה", butler: "ארתור" }, ar: { lola: "لولا", butler: "آرثر" } };
export const assistantName = (who) => LOCAL_NAMES[appLang()]?.[who] || ASSISTANTS[who] || ASSISTANTS.lola;

export function LolaAvatar({ size = 56, state = "idle", who = "lola" }) {
  return (
    <span className={"lola-av s-" + state + " who-" + (FACES[who] ? who : "lola")} style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 64 64" width={size} height={size}>{FACES[who] || FACES.lola}</svg>
    </span>
  );
}

// The floating button that starts a conversation
export function LolaButton({ onClick, raised, low, who = "lola" }) {
  const { t } = useTranslation();
  return (
    <button type="button" className={"lola-fab" + (raised ? " raised" : "") + (low ? " low" : "")} onClick={onClick}
      aria-label={t("lola.open", { name: assistantName(who) })} data-testid="lola-fab">
      <LolaAvatar size={56} who={who} />
    </button>
  );
}

// While talking: a small card above the button. Not a sheet, so the list stays in view and
// you can watch the changes land.
// Five little bars that move with your voice while it's your turn: proof she can hear you.
// Reads the level from a ref on every frame, so the rest of the app doesn't re-render.
function MicMeter({ levelRef, active }) {
  const el = useRef(null);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const tick = () => { raf = requestAnimationFrame(tick); el.current?.style.setProperty("--lv", String(levelRef?.current || 0)); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, levelRef]);
  return <span ref={el} className={"lola-meter" + (active ? " on" : "")} aria-hidden>{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ "--i": i }} />)}</span>;
}

export function LolaPanel({ status, hearing, lines, muted, onMute, onEnd, raised, low, who = "lola", levelRef }) {
  const { t } = useTranslation();
  const yourTurn = status === "listening" && !muted;
  const face = status === "speaking" ? "speaking" : status === "thinking" || status === "connecting" ? "thinking" : "listening";
  const label = status === "connecting" ? t("lola.connecting") : status === "thinking" ? t("lola.thinking")
    : status === "speaking" ? t("lola.speaking") : hearing ? t("lola.hearing") : t("lola.yourTurn");
  const lola = [...lines].reverse().find((l) => l.who === "lola");
  const you = [...lines].reverse().find((l) => l.who === "you");
  return (
    <div className={"lola-panel" + (raised ? " raised" : "") + (low ? " low" : "") + (yourTurn ? " your-turn" : "") + " is-" + status} role="dialog" aria-label={assistantName(who)} data-testid="lola-panel">
      <div className="lola-head">
        <LolaAvatar size={44} state={face} who={who} />
        <div className="lola-who">
          <strong>{assistantName(who)}</strong>
          <span className="lola-status" aria-live="polite" data-testid="lola-status">
            {status === "connecting" && <span className="lola-spin" aria-hidden />}
            {muted ? t("lola.muted") : label}
            <MicMeter levelRef={levelRef} active={yourTurn} />
          </span>
        </div>
        <button type="button" className={"lola-btn" + (muted ? " on" : "")} onClick={onMute} aria-pressed={muted}
          aria-label={muted ? t("lola.unmute") : t("lola.mute")}>
          {muted ? <Icon.MicOff /> : <Icon.Mic />}
        </button>
        <button type="button" className="lola-btn end" onClick={onEnd} aria-label={t("lola.end")}><Icon.X /></button>
      </div>
      {(lola || you) && (
        <div className="lola-lines" aria-live="polite">
          {you && <p className="lola-you">{you.text}</p>}
          {lola && <p className="lola-says">{lola.text}</p>}
        </div>
      )}
    </div>
  );
}
