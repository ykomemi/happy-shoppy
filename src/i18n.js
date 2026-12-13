import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import en from "./locales/en.json";
import es from "./locales/es.json";
import ca from "./locales/ca.json";

const ASSISTANT = { who: "Lola", theWho: "la Lola", TheWho: "La Lola" };

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      es: { translation: es },
      ca: { translation: ca },
    },
    fallbackLng: "en",
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: "shopLanguage",
      caches: ["localStorage"],
    },
    // {{who}} is the assistant's name in every string (Lola or Arthur); Catalan puts the personal
    // article before it, so it also gets {{theWho}} / {{TheWho}}: "la Lola", "l'Arthur"
    interpolation: { escapeValue: false, defaultVariables: ASSISTANT },
  });

// Called when the person picks their assistant. Mutates the same object i18next holds on to.
export function setAssistantName(name) {
  if (ASSISTANT.who === name) return;
  const art = /^[aeiouàèéíòóú]/i.test(name) ? "l'" : name === "Lola" ? "la " : "en ";
  Object.assign(ASSISTANT, { who: name, theWho: art + name, TheWho: art.charAt(0).toUpperCase() + art.slice(1) + name });
}

export default i18n;
