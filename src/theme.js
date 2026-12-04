// ─── THEMES ──────────────────────────────────────────────────────────────────
// Keys are unchanged from the previous design so saved settings keep working.
// Each theme is a palette of design tokens applied as CSS variables.
export const THEMES = {
  default: {
    // Cream: accent follows the open list type (see KINDS)
    icon: "🛒", dark: false, followsKind: true,
    bg: "#FFFBEC", surface: "#FFFFFF", surface2: "#FBF6E6",
    ink: "#1F1D17", muted: "#8A8577", hairline: "rgba(31,29,23,0.09)",
    accent: "#1F1D17", accent2: "#3A362C", accentSoft: "#F1ECDC", onAccent: "#FFFFFF",
    tag: "#F6E7B8", tagInk: "#5E4708", danger: "#D9534F",
  },
  princess: {
    icon: "👸", dark: false,
    bg: "#FBF1F5", surface: "#FFFFFF", surface2: "#FBF4F7",
    ink: "#2A1520", muted: "#86707B", hairline: "rgba(42,21,32,0.09)",
    accent: "#C2185B", accent2: "#8E24AA", accentSoft: "#F9DDE8", onAccent: "#FFFFFF",
    tag: "#FFD6E7", tagInk: "#7A0F3A", danger: "#D32F2F",
  },
  soccer: {
    icon: "⚽", dark: false,
    bg: "#EAF2EA", surface: "#FFFFFF", surface2: "#F2F6F1",
    ink: "#142018", muted: "#67756B", hairline: "rgba(20,32,24,0.09)",
    accent: "#1F8A3B", accent2: "#0F5E26", accentSoft: "#DCEEDF", onAccent: "#FFFFFF",
    tag: "#FFB020", tagInk: "#3B2500", danger: "#E5383B",
  },
  nature: {
    icon: "🌿", dark: false,
    bg: "#F1F0E6", surface: "#FFFFFF", surface2: "#F6F5EE",
    ink: "#1E2114", muted: "#727462", hairline: "rgba(30,33,20,0.10)",
    accent: "#5A7A1E", accent2: "#3B5410", accentSoft: "#E6EBD4", onAccent: "#FFFFFF",
    tag: "#F29E4C", tagInk: "#3D1F00", danger: "#D84315",
  },
  space: {
    icon: "🚀", dark: true,
    bg: "#0F1117", surface: "#1A1D27", surface2: "#232735",
    ink: "#F2F3F7", muted: "#8B90A0", hairline: "rgba(255,255,255,0.08)",
    accent: "#8B7CFF", accent2: "#4B3FD1", accentSoft: "rgba(139,124,255,0.16)", onAccent: "#FFFFFF",
    tag: "#5EE6D0", tagInk: "#062A24", danger: "#FF5A5F",
  },
  barcelona: {
    icon: "⚽", dark: false,
    bg: "#EDF0F7", surface: "#FFFFFF", surface2: "#F3F5FA",
    ink: "#0E1A2E", muted: "#66718A", hairline: "rgba(14,26,46,0.09)",
    accent: "#004D98", accent2: "#A50044", accentSoft: "#DDE6F4", onAccent: "#FFFFFF",
    tag: "#EDBB00", tagInk: "#2B2000", danger: "#A50044",
  },
};

export const THEME_ORDER = ["default", "barcelona", "princess", "soccer", "nature", "space"];

import { KINDS } from "./kinds";

export function applyTheme(T, kind) {
  const K = T.followsKind && kind ? KINDS[kind] : null;
  const accent = K ? K.color : T.accent;
  const accentText = K ? K.text : (T.followsKind ? T.ink : T.accent);
  const accent2 = K ? K.text : T.accent2;
  const accentSoft = K ? K.soft : T.accentSoft;
  const loginBg = T.followsKind
    ? "linear-gradient(160deg, #D4A73D 0%, #E06666 52%, #7B8CE6 100%)"
    : `linear-gradient(160deg, ${T.accent} 0%, ${T.accent2} 100%)`;
  const r = document.documentElement.style;
  const map = {
    bg: T.bg, surface: T.surface, surface2: T.surface2, ink: T.ink, muted: T.muted,
    hairline: T.hairline, accent, accent2, "accent-soft": accentSoft, "accent-text": accentText,
    "btn-bg": T.followsKind ? T.ink : T.accent, "btn-ink": T.followsKind ? T.bg : T.onAccent,
    "login-bg": loginBg,
    "on-accent": T.onAccent, tag: K ? K.soft : T.tag, "tag-ink": K ? K.text : T.tagInk, danger: T.danger,
    "bar-bg": T.dark ? "rgba(26,29,39,0.72)" : (T.followsKind ? "rgba(255,251,236,0.78)" : "rgba(255,255,255,0.72)"),
    "sheet-shadow": T.dark ? "0 -10px 40px rgba(0,0,0,0.6)" : "0 -10px 40px rgba(22,24,29,0.14)",
  };
  Object.entries(map).forEach(([k, v]) => r.setProperty("--" + k, v));
  document.documentElement.style.colorScheme = T.dark ? "dark" : "light";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", T.bg);
}
