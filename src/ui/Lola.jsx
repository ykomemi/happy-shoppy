import { useTranslation } from "react-i18next";
import { Icon } from "./icons";

// Lola's face: a warm peach orb with a simple, friendly face. Her expression follows the
// conversation: she blinks while idle, her ring breathes while listening, her mouth moves while talking.
export function LolaAvatar({ size = 56, state = "idle" }) {
  return (
    <span className={"lola-av s-" + state} style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 64 64" width={size} height={size}>
        <defs>
          <radialGradient id="lolaSkin" cx="38%" cy="30%" r="78%">
            <stop offset="0" stopColor="#FFD9A8" />
            <stop offset=".55" stopColor="#FFA36C" />
            <stop offset="1" stopColor="#F2704E" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="30" fill="url(#lolaSkin)" />
        <ellipse cx="24" cy="17" rx="9" ry="5" fill="#fff" opacity=".35" transform="rotate(-20 24 17)" />
        <g className="lola-eyes" fill="#3B2216">
          <ellipse cx="23.5" cy="30" rx="2.6" ry="3.4" />
          <ellipse cx="40.5" cy="30" rx="2.6" ry="3.4" />
        </g>
        <circle cx="17" cy="38" r="3.6" fill="#FF6F6F" opacity=".35" />
        <circle cx="47" cy="38" r="3.6" fill="#FF6F6F" opacity=".35" />
        <path className="lola-mouth" d="M25 39.5 Q32 46 39 39.5" fill="none" stroke="#3B2216" strokeWidth="2.6" strokeLinecap="round" />
        <ellipse className="lola-mouth-open" cx="32" cy="41.5" rx="4.2" ry="3.2" fill="#3B2216" />
      </svg>
    </span>
  );
}

// The floating button that starts a conversation
export function LolaButton({ onClick, raised, low }) {
  const { t } = useTranslation();
  return (
    <button type="button" className={"lola-fab" + (raised ? " raised" : "") + (low ? " low" : "")} onClick={onClick} aria-label={t("lola.open")} data-testid="lola-fab">
      <LolaAvatar size={56} />
    </button>
  );
}

// While talking: a small card above the button. Not a sheet, so the list stays in view and
// you can watch Lola's changes land.
export function LolaPanel({ status, hearing, lines, muted, onMute, onEnd, raised, low }) {
  const { t } = useTranslation();
  const face = status === "speaking" ? "speaking" : status === "thinking" || status === "connecting" ? "thinking" : "listening";
  const label = status === "connecting" ? t("lola.connecting") : status === "thinking" ? t("lola.thinking")
    : status === "speaking" ? t("lola.speaking") : hearing ? t("lola.hearing") : t("lola.listening");
  const lola = [...lines].reverse().find((l) => l.who === "lola");
  const you = [...lines].reverse().find((l) => l.who === "you");
  return (
    <div className={"lola-panel" + (raised ? " raised" : "") + (low ? " low" : "")} role="dialog" aria-label={t("lola.title")} data-testid="lola-panel">
      <div className="lola-head">
        <LolaAvatar size={44} state={face} />
        <div className="lola-who">
          <strong>Lola</strong>
          <span className="lola-status" aria-live="polite">{muted ? t("lola.muted") : label}</span>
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
