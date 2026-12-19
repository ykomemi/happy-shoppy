import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import en from "./locales/en.json";
import es from "./locales/es.json";
import ca from "./locales/ca.json";
import de from "./locales/de.json";
import he from "./locales/he.json";
import ar from "./locales/ar.json";
import { setAppLang, isRtl, pickLang } from "./langs";

const ASSISTANT = { who: "Lola", theWho: "la Lola", TheWho: "La Lola" };

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      es: { translation: es },
      ca: { translation: ca },
      de: { translation: de },
      he: { translation: he },
      ar: { translation: ar },
    },
    fallbackLng: "en",
    supportedLngs: ["en", "es", "ca", "de", "he", "ar"],
    nonExplicitSupportedLngs: true,
    load: "languageOnly",
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: "shopLanguage",
      caches: ["localStorage"],
    },
    // {{who}} is the assistant's name in every string (Lola or Arthur); Catalan puts the personal
    // article before it, so it also gets {{theWho}} / {{TheWho}}: "la Lola", "l'Arthur"
    interpolation: { escapeValue: false, defaultVariables: ASSISTANT },
  });

// Prompts built outside React read the app language from langs.js
// <html lang dir> follow the language, so Hebrew and Arabic lay out right-to-left
function applyLang(l) {
  setAppLang(l);
  if (typeof document === "undefined") return;
  document.documentElement.lang = pickLang(l);
  document.documentElement.dir = isRtl(l) ? "rtl" : "ltr";
}
applyLang(i18n.language);
i18n.on("languageChanged", applyLang);

// Called when the person picks their assistant. Mutates the same object i18next holds on to.
export function setAssistantName(name) {
  if (ASSISTANT.who === name) return;
  const art = /^[aeiouàèéíòóú]/i.test(name) ? "l'" : name === "Lola" ? "la " : "en ";
  Object.assign(ASSISTANT, { who: name, theWho: art + name, TheWho: art.charAt(0).toUpperCase() + art.slice(1) + name });
}

export default i18n;
