// ─── LIST KINDS ──────────────────────────────────────────────────────────────
// One config per list type. `color` fills tiles/checks, `text` is the darker
// shade used for accent-colored text so it stays readable on cream/white.
import { spokenHint, appLang } from "./langs";
export const KINDS = {
  shopping: {
    color: "#D4A73D", text: "#8F6A12", soft: "#F6ECD0",
    emoji: "🛒", checklist: true, memoryKey: "shopMemory",
  },
  travel: {
    color: "#7B8CE6", text: "#4353B8", soft: "#E4E8FA",
    emoji: "🧳", checklist: true, memoryKey: "shopMemory:travel",
  },
  notes: {
    color: "#E06666", text: "#B33A3A", soft: "#FBE3E1",
    emoji: "📝", checklist: false, memoryKey: null,
  },
  expenses: {
    color: "#5E9E7E", text: "#2F6B4F", soft: "#DDEFE4",
    emoji: "💳", checklist: false, memoryKey: "shopMemory:expenses",
  },
  birthdays: {
    color: "#B565A7", text: "#7E3A73", soft: "#F4E3F0",
    emoji: "🎂", checklist: false, memoryKey: null,
    privateOnly: true, // kept on this phone only, no family version (for now)
  },
  holidays: {
    color: "#E07B3C", text: "#9A4B16", soft: "#FAE4D4",
    emoji: "🎉", checklist: false, memoryKey: null,
    privateOnly: true,
  },
  ideas: {
    color: "#2FA3B5", text: "#1E6F7C", soft: "#DDF1F4",
    emoji: "💡", checklist: false, memoryKey: null,
  },
  recipes: {
    color: "#E2683C", text: "#9C3E1A", soft: "#FCE7DD",
    emoji: "🍳", checklist: false, memoryKey: null,
  },
};

export const KIND_ORDER = ["shopping", "travel", "notes", "expenses", "birthdays", "holidays", "ideas", "recipes"];

// localStorage keys for the private ("My list") scope. Shopping keeps the
// original keys so existing private lists carry over untouched.
export const myItemsKey = (kind) => (kind === "shopping" ? "myListItems" : `myListItems:${kind}`);
export const myHistoryKey = (kind) => (kind === "shopping" ? "myListHistory" : `myListHistory:${kind}`);

// ─── TRAVEL EMOJI ────────────────────────────────────────────────────────────
export const TRAVEL_EMOJIS = {
  passport: "🛂", pasaporte: "🛂", passaport: "🛂",
  dni: "🪪", id: "🪪", "id card": "🪪", identidad: "🪪", identitat: "🪪",
  boarding: "🎫", ticket: "🎫", billete: "🎫", bitllet: "🎫", "tarjeta de embarque": "🎫", "targeta d'embarcament": "🎫",
  taxi: "🚕", uber: "🚕", cabify: "🚕", ride: "🚕",
  flight: "✈️", "check in": "✈️", vuelo: "✈️", vol: "✈️", plane: "✈️", avión: "✈️", avió: "✈️", airport: "✈️", aeropuerto: "✈️", aeroport: "✈️", "check-in": "✈️",
  car: "🚗", coche: "🚗", cotxe: "🚗", gasolina: "⛽", fuel: "⛽", parking: "🅿️", aparcamiento: "🅿️", aparcament: "🅿️",
  train: "🚆", tren: "🚆", renfe: "🚆",
  bus: "🚌", autobús: "🚌",
  hotel: "🏨", airbnb: "🏠", apartment: "🏠", apartamento: "🏠", apartament: "🏠",
  booking: "🗓️", reserva: "🗓️", confirmation: "🗓️", confirmación: "🗓️", confirmació: "🗓️",
  address: "📍", dirección: "📍", adreça: "📍",
  charger: "🔌", cargador: "🔌", carregador: "🔌", adapter: "🔌", adaptador: "🔌", "power bank": "🔋", batería: "🔋", bateria: "🔋",
  headphones: "🎧", auriculares: "🎧", auriculars: "🎧",
  phone: "📱", móvil: "📱", mòbil: "📱", laptop: "💻", portátil: "💻", portàtil: "💻",
  camera: "📷", cámara: "📷", càmera: "📷",
  sunscreen: "🧴", "crema solar": "🧴", liquids: "🧴", líquidos: "🧴", líquids: "🧴", toiletries: "🧴", neceser: "🧴",
  toothbrush: "🪥", cepillo: "🪥", raspall: "🪥",
  clothes: "👕", ropa: "👕", roba: "👕", "t-shirt": "👕", camiseta: "👕", pyjamas: "👕", pijama: "👕",
  shoes: "👟", zapatos: "👟", zapatillas: "👟", sabates: "👟",
  swimsuit: "🩱", bañador: "🩱", banyador: "🩱", towel: "🏖️", toalla: "🏖️", tovallola: "🏖️",
  jacket: "🧥", chaqueta: "🧥", jaqueta: "🧥", abrigo: "🧥", umbrella: "🌂", paraguas: "🌂", paraigua: "🌂",
  sunglasses: "🕶️", "gafas de sol": "🕶️", "ulleres de sol": "🕶️",
  money: "💶", cash: "💶", dinero: "💶", efectivo: "💶", diners: "💶", efectiu: "💶", euros: "💶",
  card: "💳", tarjeta: "💳", targeta: "💳",
  keys: "🔑", llaves: "🔑", claus: "🔑",
  medicine: "💊", medicinas: "💊", medicaments: "💊", pastillas: "💊",
  insurance: "📄", seguro: "📄", assegurança: "📄", visa: "📄", documents: "📄", documentos: "📄",
  book: "📖", libro: "📖", llibre: "📖", kindle: "📖",
  map: "🗺️", mapa: "🗺️",
  snacks: "🍫", water: "💧", agua: "💧", aigua: "💧",
  pillow: "😴", almohada: "😴", coixí: "😴",
  suitcase: "🧳", maleta: "🧳", bag: "🎒", mochila: "🎒", motxilla: "🎒",
  plants: "🪴", plantas: "🪴", plantes: "🪴", window: "🪟", ventanas: "🪟", finestres: "🪟",
  lights: "💡", luces: "💡", llums: "💡",
  // German (compounds split on hyphens; 4+ letter keys also match as a prefix)
  reisepass: "🛂", ausweis: "🪪", personalausweis: "🪪", bordkarte: "🎫", fahrkarte: "🎫", zugticket: "🎫",
  flug: "✈️", flughafen: "✈️", einchecken: "✈️", auto: "🚗", tankstelle: "⛽", tanken: "⛽", parkplatz: "🅿️", parken: "🅿️",
  zug: "🚆", bahn: "🚆", ferienwohnung: "🏠", wohnung: "🏠", buchung: "🗓️", buchungen: "🗓️", bestätigung: "🗓️", buchungsbestätigung: "🗓️",
  adresse: "📍", abholadresse: "📍", hoteladresse: "📍", ladekabel: "🔌", ladegerät: "🔌", powerbank: "🔋", kopfhörer: "🎧", handy: "📱",
  kamera: "📷", sonnencreme: "🧴", flüssigkeiten: "🧴", flüssigkeitenbeutel: "🧴", kulturbeutel: "🧴", zahnbürste: "🪥",
  kleidung: "👕", schlafanzug: "👕", unterwäsche: "👕", socken: "👕", schuhe: "👟", badeanzug: "🩱", badehose: "🩱", handtuch: "🏖️",
  jacke: "🧥", regenschirm: "🌂", sonnenbrille: "🕶️", bargeld: "💶", karte: "💳", schlüssel: "🔑", medikamente: "💊",
  versicherung: "📄", dokumente: "📄", buch: "📖", landkarte: "🗺️", wasser: "💧", kissen: "😴", koffer: "🧳", rucksack: "🎒",
  pflanzen: "🪴", fenster: "🪟", licht: "💡", lichter: "💡",
  // Hebrew and Arabic
  דרכון: "🛂", "תעודת זהות": "🪪", "כרטיס עלייה": "🎫", כרטיס: "🎫", טיסה: "✈️", מונית: "🚕", רכבת: "🚆", מלון: "🏨", מטען: "🔌", "סוללה ניידת": "🔋",
  אוזניות: "🎧", "מברשת שיניים": "🪥", "משקפי שמש": "🕶️", מפתחות: "🔑", בגדים: "👕", נעליים: "👟", מעיל: "🧥", ספר: "📖", מים: "💧", "פיג׳מה": "👕",
  "جواز السفر": "🛂", الهوية: "🪪", "بطاقة الصعود": "🎫", تذكرة: "🎫", طيران: "✈️", "سيارة الأجرة": "🚕", القطار: "🚆", الفندق: "🏨", شاحن: "🔌", بطارية: "🔋",
  سماعات: "🎧", "فرشاة أسنان": "🪥", "نظارة شمسية": "🕶️", مفاتيح: "🔑", ملابس: "👕", أحذية: "👟", سترة: "🧥", كتاب: "📖", ماء: "💧", بيجامة: "👕",
};

// ─── TRAVEL TEMPLATES ────────────────────────────────────────────────────────
export const TRAVEL_TEMPLATES = [
  {
    id: "flight", emoji: "✈️",
    items: {
      en: ["Passport or ID", "Boarding pass", "Phone charger", "Headphones", "Liquids bag", "Power bank", "Check in online"],
      es: ["Pasaporte o DNI", "Tarjeta de embarque", "Cargador del móvil", "Auriculares", "Bolsa de líquidos", "Batería externa", "Hacer check-in online"],
      ca: ["Passaport o DNI", "Targeta d'embarcament", "Carregador del mòbil", "Auriculars", "Bossa de líquids", "Bateria externa", "Fer el check-in en línia"],
      de: ["Reisepass oder Ausweis", "Bordkarte", "Handy-Ladekabel", "Kopfhörer", "Flüssigkeitenbeutel", "Powerbank", "Online einchecken"],
      he: ["דרכון או תעודת זהות", "כרטיס עלייה למטוס", "מטען לטלפון", "אוזניות", "שקית נוזלים", "סוללה ניידת", "צ׳ק־אין אונליין"],
      ar: ["جواز السفر أو الهوية", "بطاقة الصعود", "شاحن الهاتف", "سماعات", "كيس السوائل", "بطارية متنقلة", "تسجيل الوصول عبر الإنترنت"],
    },
  },
  {
    id: "ride", emoji: "🚕",
    items: {
      en: ["Book the taxi", "Pickup address", "Booking confirmation", "Card or cash", "Phone charged"],
      es: ["Reservar el taxi", "Dirección de recogida", "Confirmación de la reserva", "Tarjeta o efectivo", "Móvil cargado"],
      ca: ["Reservar el taxi", "Adreça de recollida", "Confirmació de la reserva", "Targeta o efectiu", "Mòbil carregat"],
      de: ["Taxi bestellen", "Abholadresse", "Buchungsbestätigung", "Karte oder Bargeld", "Handy aufgeladen"],
      he: ["להזמין מונית", "כתובת איסוף", "אישור הזמנה", "כרטיס אשראי או מזומן", "טלפון טעון"],
      ar: ["حجز سيارة الأجرة", "عنوان الاستلام", "تأكيد الحجز", "بطاقة أو نقود", "هاتف مشحون"],
    },
  },
  {
    id: "train", emoji: "🚆",
    items: {
      en: ["Train ticket", "ID card", "Phone charger", "Snacks", "Water", "Book"],
      es: ["Billete de tren", "DNI", "Cargador del móvil", "Snacks", "Agua", "Libro"],
      ca: ["Bitllet de tren", "DNI", "Carregador del mòbil", "Snacks", "Aigua", "Llibre"],
      de: ["Zugticket", "Ausweis", "Handy-Ladekabel", "Snacks", "Wasser", "Buch"],
      he: ["כרטיס רכבת", "תעודת זהות", "מטען לטלפון", "חטיפים", "מים", "ספר"],
      ar: ["تذكرة القطار", "بطاقة الهوية", "شاحن الهاتف", "وجبات خفيفة", "ماء", "كتاب"],
    },
  },
  {
    id: "hotel", emoji: "🏨",
    items: {
      en: ["Hotel booking", "Hotel address", "Toothbrush", "Toiletries", "Pyjamas", "Phone charger"],
      es: ["Reserva del hotel", "Dirección del hotel", "Cepillo de dientes", "Neceser", "Pijama", "Cargador del móvil"],
      ca: ["Reserva de l'hotel", "Adreça de l'hotel", "Raspall de dents", "Neceser", "Pijama", "Carregador del mòbil"],
      de: ["Hotelbuchung", "Hoteladresse", "Zahnbürste", "Kulturbeutel", "Schlafanzug", "Handy-Ladekabel"],
      he: ["הזמנת המלון", "כתובת המלון", "מברשת שיניים", "תיק רחצה", "פיג׳מה", "מטען לטלפון"],
      ar: ["حجز الفندق", "عنوان الفندق", "فرشاة أسنان", "أدوات العناية", "بيجامة", "شاحن الهاتف"],
    },
  },
  {
    id: "weekend", emoji: "🎒",
    items: {
      en: ["Clothes", "Shoes", "Jacket", "Toothbrush", "Sunglasses", "Keys", "Water the plants"],
      es: ["Ropa", "Zapatos", "Chaqueta", "Cepillo de dientes", "Gafas de sol", "Llaves", "Regar las plantas"],
      ca: ["Roba", "Sabates", "Jaqueta", "Raspall de dents", "Ulleres de sol", "Claus", "Regar les plantes"],
      de: ["Kleidung", "Schuhe", "Jacke", "Zahnbürste", "Sonnenbrille", "Schlüssel", "Pflanzen gießen"],
      he: ["בגדים", "נעליים", "מעיל", "מברשת שיניים", "משקפי שמש", "מפתחות", "להשקות את העציצים"],
      ar: ["ملابس", "أحذية", "سترة", "فرشاة أسنان", "نظارة شمسية", "مفاتيح", "سقي النباتات"],
    },
  },
];

// ─── AI PROMPTS ──────────────────────────────────────────────────────────────
// a getter, so it follows the app's language at the time of the call
const langRule = () => "IMPORTANT: Return text in the SAME language the user used. " + spokenHint(appLang());

export function voicePrompt(kind, transcript) {
  if (kind === "notes") {
    return (
      "You are a dictation assistant. Speech recognition captured this note: \"" + transcript + "\"\n\n" +
      "Clean it up: fix punctuation, capitalisation and obvious speech-recognition mistakes. Do not summarise, shorten, add content or change the meaning.\n\n" +
      langRule() + "\n\nReturn ONLY the cleaned note text, no quotes, no markdown."
    );
  }
  if (kind === "shopping") {
    // Unchanged from the original, proven shopping prompt
    return (
      "You are a multilingual shopping list assistant working in Barcelona, Spain. The user just spoke and the speech recognition captured: \"" + transcript + "\"\n\n" +
      spokenHint(appLang()) + "\n\n" +
      "Your job:\n" +
      "- Extract ALL items that could be bought in a supermarket\n" +
      "- Understand quantities in any language (dos, two, dues, 2)\n" +
      "- Handle brand names (Cola Cao, Fairy, Mercadona brand, etc)\n" +
      "- If a word sounds like a product even if misspelled by speech recognition, include it\n\n" +
      "IMPORTANT: Return item names in the SAME language the user spoke them. Do not translate. If they said 'llet' keep 'llet', if they said 'leche' keep 'leche', if they said 'milk' keep 'milk'. The app will handle display.\n\n" +
      "Return ONLY valid JSON, no markdown, no explanation:\n" +
      "[{\"name\":\"item name\",\"qty\":\"quantity or empty string\"}]\n\n" +
      "If nothing shopping-related was detected return: []"
    );
  }
  const what = kind === "travel"
    ? "Extract ALL travel to-dos and things to pack or bring (documents, tickets, bookings, rides, clothes, gadgets, tasks before leaving)."
    : "Extract ALL items that could be bought in a supermarket. Handle brand names (Cola Cao, Fairy, Mercadona brand, etc).";
  return (
    "You are a multilingual list assistant working in Barcelona, Spain. The user just spoke and the speech recognition captured: \"" + transcript + "\"\n\n" +
    "Your job:\n- " + what + "\n" +
    "- Understand quantities in any language (dos, two, dues, 2)\n" +
    "- If a word sounds like a valid item even if misspelled by speech recognition, include it\n\n" +
    langRule() + "\n\n" +
    "Return ONLY valid JSON, no markdown, no explanation:\n" +
    "[{\"name\":\"item name\",\"qty\":\"quantity or empty string\"}]\n\n" +
    "If nothing relevant was detected return: []"
  );
}

// Notes: a short title and the full description, ready for the review form
const NOTE_JSON = 'Return ONLY a JSON object, no markdown: {"title":"…","description":"…","urgent":false}';
const URGENT_RULE = '- urgent: true only if the note itself says it is urgent or important (urgent, urgente, importante, important, ASAP, cuanto antes, as soon as possible, today without fail); otherwise false.\n';
// words that make a note urgent when there is no AI to ask
const URGENT_WORDS = /\b(urgent|urgente|urgentemente|importante|important|asap|cuanto antes|lo antes posible|as soon as possible|urgencia)\b/i;
export const isUrgent = (n) => n?.category === "urgent";
export function noteVoicePrompt(transcript) {
  return (
    "You are a note-taking assistant. Speech recognition captured this note: \"" + transcript + "\"\n\n" +
    "Think about what the person wants to remember, then:\n" +
    "- title: a short, specific title (2 to 7 words) that says what the note is about, like a task or a subject. No ending period.\n" +
    "- description: the full note, cleaned up: fix punctuation, capitalisation and obvious speech-recognition mistakes. Keep every detail (names, numbers, dates, places). Do not summarise or add anything. If the whole note fits in the title, use an empty string.\n" +
    URGENT_RULE + langRule() + "\n\n" + NOTE_JSON
  );
}
export function notePhotoPrompt() {
  return (
    "Read the text in this image (handwritten or printed, a whiteboard, a letter, a screenshot or a sign) and turn it into one note.\n" +
    "- title: a short, specific title (2 to 7 words) saying what it is about.\n" +
    "- description: the text, transcribed faithfully in its original language, keeping line breaks and every detail.\n" +
    URGENT_RULE +
    'If there is no readable text, return {"title":"","description":"","urgent":false}.\n' + NOTE_JSON
  );
}
// Offline / AI-down fallback: first words as the title, everything as the description
export function localNote(text) {
  const clean = String(text || "").trim().replace(/\s+/g, " ");
  if (!clean) return { title: "", description: "", urgent: false };
  const urgent = URGENT_WORDS.test(clean);
  if (clean.length <= 60) return { title: clean.charAt(0).toUpperCase() + clean.slice(1), description: "", urgent };
  const cut = clean.slice(0, 60).replace(/\s+\S*$/, "");
  return { title: cut.charAt(0).toUpperCase() + cut.slice(1) + "…", description: clean.charAt(0).toUpperCase() + clean.slice(1), urgent };
}
export function parseNote(text) {
  try {
    const m = String(text || "").replace(/```json|```/g, "").match(/\{.*\}/s);
    let o = null;
    // models sometimes put real line breaks inside the strings; JSON needs them escaped
    if (m) { try { o = JSON.parse(m[0]); } catch { o = JSON.parse(m[0].replace(/\r?\n/g, "\\n")); } }
    const title = String(o?.title || "").trim(), description = String(o?.description || "").trim();
    const urgent = o?.urgent === true || o?.urgent === "true";
    return title || description ? { title: title || localNote(description).title, description, urgent } : null;
  } catch { return null; }
}

export function photoPrompt(kind) {
  if (kind === "notes") {
    return "Transcribe the text in this image (handwritten or printed) as a single note. Keep the original language and line breaks. Return ONLY the text. If there is no readable text, return an empty string.";
  }
  if (kind === "shopping") {
    return 'Extract any shopping list items from this image. Return ONLY a JSON array, no markdown, no explanation. Each object: {"name":"item name","qty":"quantity if visible else empty string"}. Example: [{"name":"Milk","qty":"2L"},{"name":"Bread","qty":""}]. If nothing found return [].';
  }
  const what = "travel to-dos or packing items";
  return 'Extract any ' + what + ' from this image. Return ONLY a JSON array, no markdown, no explanation. Each object: {"name":"item name","qty":"quantity if visible else empty string"}. Keep the original language. If nothing found return [].';
}
