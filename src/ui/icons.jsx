// Minimal stroke icon set (24px grid, currentColor).
const base = {
  width: 24, height: 24, viewBox: "0 0 24 24", fill: "none",
  stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round",
  "aria-hidden": true,
};

export const Icon = {
  List: (p) => (
    <svg {...base} {...p}>
      <path d="M9 6.5h11M9 12h11M9 17.5h11" />
      <path d="M3.8 6.4l1.2 1.2 2.1-2.4" />
      <path d="M3.8 11.9l1.2 1.2 2.1-2.4" />
      <path d="M3.8 17.4l1.2 1.2 2.1-2.4" />
    </svg>
  ),
  Clock: (p) => (
    <svg {...base} {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  ),
  Sliders: (p) => (
    <svg {...base} {...p}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2.2" />
      <circle cx="9" cy="17" r="2.2" />
    </svg>
  ),
  Share: (p) => (
    <svg {...base} {...p}>
      <path d="M12 3.5v11M8 7.2l4-3.7 4 3.7" />
      <path d="M7.5 10.5H6.8A1.8 1.8 0 0 0 5 12.3v6.4a1.8 1.8 0 0 0 1.8 1.8h10.4a1.8 1.8 0 0 0 1.8-1.8v-6.4a1.8 1.8 0 0 0-1.8-1.8h-.7" />
    </svg>
  ),
  More: (p) => (
    <svg {...base} {...p}>
      <circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  ),
  Camera: (p) => (
    <svg {...base} {...p}>
      <path d="M4 8.8A1.8 1.8 0 0 1 5.8 7h1.9l1.5-2.2h5.6L16.3 7h1.9A1.8 1.8 0 0 1 20 8.8v8.4a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 17.2z" />
      <circle cx="12" cy="12.6" r="3.3" />
    </svg>
  ),
  Mic: (p) => (
    <svg {...base} {...p}>
      <rect x="9" y="3.5" width="6" height="11" rx="3" />
      <path d="M5.8 11.5a6.2 6.2 0 0 0 12.4 0M12 17.7v2.8" />
    </svg>
  ),
  MicOff: (p) => (
    <svg {...base} {...p}>
      <path d="M9 9V6.5a3 3 0 0 1 5.6-1.5M15 10.5v1a3 3 0 0 1-4.6 2.5" />
      <path d="M5.8 11.5a6.2 6.2 0 0 0 10.3 4.6M18.2 11.5a6 6 0 0 1-.4 2.2M12 17.7v2.8M4 4l16 16" />
    </svg>
  ),
  ArrowUp: (p) => (
    <svg {...base} strokeWidth={2.3} {...p}>
      <path d="M12 19V5.5M6.5 11 12 5.5l5.5 5.5" />
    </svg>
  ),
  Trash: (p) => (
    <svg {...base} {...p}>
      <path d="M4.5 6.8h15M9.5 6.8V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.8" />
      <path d="M6.5 6.8l.9 12a1.8 1.8 0 0 0 1.8 1.7h5.6a1.8 1.8 0 0 0 1.8-1.7l.9-12" />
    </svg>
  ),
  Check: (p) => (
    <svg {...base} strokeWidth={2.8} {...p}>
      <path d="M6 12.5l4 4 8-9" />
    </svg>
  ),
  Chevron: (p) => (
    <svg {...base} strokeWidth={2.2} {...p}>
      <path d="M7 10l5 5 5-5" />
    </svg>
  ),
  Restore: (p) => (
    <svg {...base} {...p}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9" />
      <path d="M4.5 4.5V9H9" />
    </svg>
  ),
  People: (p) => (
    <svg {...base} {...p}>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
      <circle cx="16.8" cy="9.5" r="2.5" />
      <path d="M16.5 14.6c2.1.2 3.6 1.7 4 4.4" />
    </svg>
  ),
  Person: (p) => (
    <svg {...base} {...p}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5" />
    </svg>
  ),
  Move: (p) => (
    <svg {...base} {...p}>
      <path d="M4 12h12M12 7.5 16.5 12 12 16.5" />
      <path d="M20 5v14" />
    </svg>
  ),
  Broom: (p) => (
    <svg {...base} {...p}>
      <path d="M14.5 3.5 11 11" />
      <path d="M6.5 11.5h9l1.5 9h-12z" />
      <path d="M9 15v5.5M12.5 15v5.5" />
    </svg>
  ),
  Sparkle: (p) => (
    <svg {...base} {...p}>
      <path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.5 6.5l2.3 2.3M15.2 15.2l2.3 2.3M17.5 6.5l-2.3 2.3M8.8 15.2l-2.3 2.3" />
    </svg>
  ),
  Logout: (p) => (
    <svg {...base} {...p}>
      <path d="M14 4.5H7A1.5 1.5 0 0 0 5.5 6v12A1.5 1.5 0 0 0 7 19.5h7" />
      <path d="M11 12h9.5M17 8.5l3.5 3.5-3.5 3.5" />
    </svg>
  ),
  Cart: (p) => (
    <svg {...base} {...p}>
      <path d="M3.5 4.5h2.2l2 10.2a1.6 1.6 0 0 0 1.6 1.3h7.6a1.6 1.6 0 0 0 1.6-1.2l1.4-6.3H6.7" />
      <circle cx="9.8" cy="19.6" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="16.6" cy="19.6" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  ),
  Plane: (p) => (
    <svg {...base} {...p}>
      <path d="M10.2 13.8 4 11.6l1.3-1.3 7 .6 4.3-4.4c.9-.9 2.4-1.1 3-.5.6.6.4 2.1-.5 3l-4.4 4.3.6 7-1.3 1.3-2.2-6.2-2.9 2.8.3 2.4-1 1-1.4-3.1-3.1-1.4 1-1 2.4.3z" />
    </svg>
  ),
  Pencil: (p) => (
    <svg {...base} {...p}>
      <path d="M4.5 19.5l1-4.2L15.8 5a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.7 18.5z" />
      <path d="M13.8 7l3.2 3.2M4.5 19.5h15" />
    </svg>
  ),
  // Back and Next point the other way in right-to-left languages
  Back: (p) => (
    <svg {...base} strokeWidth={2.3} {...p} className={"rtl-flip " + (p.className || "")}>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  ),
  Next: (p) => (
    <svg {...base} strokeWidth={2.3} {...p} className={"rtl-flip " + (p.className || "")}>
      <path d="M9 5l7 7-7 7" />
    </svg>
  ),
  Calendar: (p) => (
    <svg {...base} {...p}>
      <rect x="3.8" y="5.2" width="16.4" height="15" rx="2.4" />
      <path d="M3.8 9.8h16.4M8.2 3.4v3.4M15.8 3.4v3.4" />
    </svg>
  ),
  Cards: (p) => (
    <svg {...base} {...p}>
      <rect x="4" y="4" width="16" height="7" rx="2" />
      <rect x="4" y="13" width="16" height="7" rx="2" />
    </svg>
  ),
  Archive: (p) => (
    <svg {...base} {...p}>
      <rect x="3.5" y="4.5" width="17" height="4.5" rx="1.2" />
      <path d="M5.2 9v9.3a1.7 1.7 0 0 0 1.7 1.7h10.2a1.7 1.7 0 0 0 1.7-1.7V9M10 13h4" />
    </svg>
  ),
  Table: (p) => (
    <svg {...base} {...p}>
      <rect x="3.8" y="4.8" width="16.4" height="14.4" rx="2.4" />
      <path d="M3.8 9.6h16.4M3.8 14.4h16.4M10 9.6v9.6" />
    </svg>
  ),
  Image: (p) => (
    <svg {...base} {...p}>
      <rect x="3.8" y="4.8" width="16.4" height="14.4" rx="2.4" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M20.2 15.5l-4.6-4.4-6.8 8.1" />
    </svg>
  ),
  Wallet: (p) => (
    <svg {...base} {...p}>
      <path d="M4.5 7.5A2.5 2.5 0 0 1 7 5h10.5v3" />
      <rect x="4.5" y="7.5" width="15.5" height="11.5" rx="2.5" />
      <path d="M16 13.2h4" />
      <circle cx="16.4" cy="13.2" r=".4" fill="currentColor" />
    </svg>
  ),
  Cake: (p) => (
    <svg {...base} {...p}>
      <path d="M12 3.2c.9 1 1 1.9.1 2.7-.9-.8-1-1.7-.1-2.7z" fill="currentColor" />
      <path d="M12 6.6v3" />
      <path d="M5 13.6V19.5h14v-5.9" />
      <path d="M4.5 11.6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v1.1c-1.25 1.25-2.5 1.25-3.75 0-1.25 1.25-2.5 1.25-3.75 0-1.25 1.25-2.5 1.25-3.75 0-1.25 1.25-2.5 1.25-3.75 0z" />
      <path d="M3.5 19.5h17" />
    </svg>
  ),
  Bell: (p) => (
    <svg {...base} {...p}>
      <path d="M6.2 16.5V11a5.8 5.8 0 0 1 11.6 0v5.5l1.6 1.8H4.6z" />
      <path d="M10 20.6a2.2 2.2 0 0 0 4 0" />
    </svg>
  ),
  Bulb: (p) => (
    <svg {...base} {...p}>
      <path d="M9 17.5h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.3v.4h5v-.4c0-.9.4-1.7 1.1-2.3A6 6 0 0 0 12 3z" />
    </svg>
  ),
  Flag: (p) => (
    <svg {...base} {...p}>
      <path d="M5.5 21V4" />
      <path d="M5.5 4.6c2.2-1.3 4.3-1.3 6.5 0s4.3 1.3 6.5 0v8.6c-2.2 1.3-4.3 1.3-6.5 0s-4.3-1.3-6.5 0" />
    </svg>
  ),
  Today: (p) => (
    <svg {...base} {...p}>
      <rect x="3.5" y="3.5" width="7.5" height="9" rx="2" />
      <rect x="13" y="3.5" width="7.5" height="5.5" rx="2" />
      <rect x="13" y="11" width="7.5" height="9.5" rx="2" />
      <rect x="3.5" y="14.5" width="7.5" height="6" rx="2" />
    </svg>
  ),
  Stats: (p) => (
    <svg {...base} {...p}>
      <path d="M5 20V13.5M10 20V6M15 20v-8.5M20 20V9" />
    </svg>
  ),
  Pot: (p) => (
    <svg {...base} {...p}>
      <path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-6Z" />
      <path d="M2 10h2M20 10h2M9 6.5c0-1 .8-1.5.8-2.5M12 6.5c0-1 .8-1.5.8-2.5M15 6.5c0-1 .8-1.5.8-2.5" />
    </svg>
  ),
  Plus: (p) => (
    <svg {...base} {...p}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  Search: (p) => (
    <svg {...base} {...p}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  ),
  X: (p) => (
    <svg {...base} {...p}>
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </svg>
  ),
  Template: (p) => (
    <svg {...base} {...p}>
      <rect x="4" y="3.8" width="16" height="16.4" rx="2.4" />
      <path d="M8 8.5h8M8 12h8M8 15.5h5" />
    </svg>
  ),
};

// The Listas mark (same geometry as public/icon.svg), drawn in the ink color
export function LogoMark({ size = 72 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 500 500" aria-hidden="true" fill="currentColor">
      <rect x="135.71" y="152.57" width="228.57" height="50" rx="25"/>
      <rect x="135.71" y="225" width="146.86" height="50" rx="25"/>
      <rect x="135.71" y="297.43" width="64" height="50" rx="25"/>
    </svg>
  );
}
