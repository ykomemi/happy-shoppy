// The app's languages, in one place. The UI strings live in locales/<code>.json; everything that
// talks to an AI (prompts, the voice assistant, speech recognition) takes its language from here.
export const LANGS = {
  en: { label: "English", name: "English", speech: "en-GB" },
  es: { label: "Español", name: "Spanish (Spain)", speech: "es-ES" },
  ca: { label: "Català", name: "Catalan", speech: "ca-ES" },
  de: { label: "Deutsch", name: "German", speech: "de-DE" },
  he: { label: "עברית", name: "Hebrew", speech: "he-IL" },
  ar: { label: "العربية", name: "Arabic", speech: "ar-SA" },
};
export const LANG_CODES = Object.keys(LANGS);

// "de-AT" → "de"; anything we don't have → English
export const pickLang = (l) => {
  const c = String(l || "").slice(0, 2).toLowerCase();
  return LANGS[c] ? c : "en";
};
export const langName = (l) => LANGS[pickLang(l)].name;
export const speechLocale = (l) => LANGS[pickLang(l)].speech;

// For prompts that read what people typed or said: their app language first, but any language
// (or a mix) is fine, and their own words stay in the language they used.
export const spokenHint = (l) =>
  `The app is set to ${langName(l)}, but people may use any language or mix several ` +
  "(Spanish, Catalan and English together is common in Barcelona). Keep each word in the language it was said; don't translate.";

// The language the app is showing right now (set by i18n), for prompts built far from React
let current = "en";
export const setAppLang = (l) => { current = pickLang(l); };
export const appLang = () => current;

// The locale for dates and numbers: Arabic keeps Western digits (1, 2, 3) so prices and amounts read the same
export const intlLocale = (l) => (pickLang(l) === "ar" ? "ar-u-nu-latn" : pickLang(l));

// Right-to-left languages, and the sign to multiply sideways movement by (swipes, sliders)
export const RTL = ["he", "ar"];
export const isRtl = (l) => RTL.includes(pickLang(l));
export const rtlSign = () => (typeof document !== "undefined" && document.documentElement.dir === "rtl" ? -1 : 1);
