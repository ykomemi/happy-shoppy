import { useEffect, useState } from "react";

// Launch animation: three dots fade in, centred, then grow sideways into the
// three bars of the Listas mark, then the overlay fades away. Plays once per
// app start (not on in-app reloads), never blocks loading underneath, and is
// skipped when the phone asks for reduced motion.
// Switched off for now: see SHOW_INTRO in main.jsx.
const BARS = [228.57, 146.86, 64]; // logo bar lengths (bar height = 50)

export function Intro() {
  const [phase, setPhase] = useState(() => {
    try {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "done";
      if (sessionStorage.getItem("introPlayed")) return "done";
    } catch {}
    return "dots";
  });

  useEffect(() => {
    if (phase === "done") return;
    try { sessionStorage.setItem("introPlayed", "1"); } catch {}
    const t1 = setTimeout(() => setPhase("grow"), 320);
    const t2 = setTimeout(() => setPhase("out"), 1050);
    const t3 = setTimeout(() => setPhase("done"), 1350);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []);

  if (phase === "done") return null;
  const unit = 0.62; // px per logo unit → top bar ≈ 142 px
  const h = 50 * unit;
  return (
    <div className={"intro intro-" + phase} aria-hidden="true">
      <div className="intro-mark" style={{ gap: 22.43 * unit }}>
        {BARS.map((w, i) => (
          <span
            key={i}
            className="intro-bar"
            style={{
              height: h, borderRadius: h,
              width: phase === "dots" ? h : w * unit,
              transitionDelay: phase === "grow" ? `${i * 70}ms` : "0ms",
              animationDelay: `${i * 70}ms`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
