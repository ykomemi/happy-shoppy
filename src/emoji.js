import { TRAVEL_EMOJIS, KINDS } from "./kinds";
import { guessCategory, categoryOf } from "./expenses";

// ─── EMOJIS ──────────────────────────────────────────────────────────────────
export const EMOJIS = {
  // German first: its words are longer and more specific ("salat" before "sal", "eier" not "ei")
  milch:"🥛",käse:"🧀",joghurt:"🥛",sahne:"🫙",eier:"🥚",brötchen:"🥖",brotes:"🌱",brot:"🍞",mehl:"🌾",
  äpfel:"🍎",apfel:"🍎",banane:"🍌",zitrone:"🍋",erdbeer:"🍓",trauben:"🍇",birne:"🍐",kirsch:"🍒",pfirsich:"🍑",
  ananas:"🍍",kartoffel:"🥔",zwiebel:"🧅",knoblauch:"🧄",karotte:"🥕",möhre:"🥕",paprika:"🫑",gurke:"🥒",
  brokkoli:"🥦",blumenkohl:"🥦",salat:"🥬",spinat:"🥬",pilze:"🍄",champignon:"🍄",
  hähnchen:"🍗",hühnchen:"🍗",rindfleisch:"🥩",hackfleisch:"🥩",schwein:"🥩",wurst:"🌭",würstchen:"🌭",schinken:"🥩",speck:"🥓",
  lachs:"🐟",thunfisch:"🐟",fisch:"🐟",garnelen:"🦐",nudeln:"🍝",reis:"🍚",linsen:"🫘",bohnen:"🫘",kichererbsen:"🫘",
  essig:"🫙",zucker:"🍬",salz:"🧂",honig:"🍯",marmelade:"🍯",wasser:"💧",saft:"🧃",kaffee:"☕",bier:"🍺",wein:"🍷",
  schokolade:"🍫",kekse:"🍪",kuchen:"🎂",nüsse:"🥜",mandeln:"🥜",suppe:"🍲",tiefkühl:"🧊",
  seife:"🧼",toilettenpapier:"🧻",küchenrolle:"🧻",waschmittel:"🫧",spülmittel:"🫧",putzmittel:"🧹",windeln:"👶",
  // Hebrew (longer words first: "תפוחי אדמה" before "תפוח", "דגני" before "דג")
  "תפוחי אדמה":"🥔",תפוח:"🍎",חלבון:"🥚",חלב:"🥛",לחם:"🍞",פיתה:"🥙",ביצים:"🥚",גבינה:"🧀",יוגורט:"🥛",חמאה:"🧈",שמנת:"🫙",
  עגבני:"🍅",מלפפון:"🥒",בננ:"🍌",לימון:"🍋",בצל:"🧅",שום:"🧄",גזר:"🥕",פלפל:"🫑",חסה:"🥬",עוף:"🍗",בשר:"🥩",נקניק:"🌭",
  דגני:"🥣",דג:"🐟",סלמון:"🐟",טונה:"🐟",אורז:"🍚",פסטה:"🍝",קמח:"🌾",סוכר:"🍬",מלח:"🧂",שמן:"🫙",טחינה:"🫙",חומוס:"🫘",
  קפה:"☕",מים:"💧",מיץ:"🧃",בירה:"🍺",יין:"🍷",שוקולד:"🍫",עוגיות:"🍪",עוגה:"🎂",גלידה:"🍦",סבון:"🧼",שמפו:"🧴",
  "נייר טואלט":"🧻",חיתולים:"👶",
  // Arabic
  حليب:"🥛",خبز:"🍞",بيض:"🥚",جبن:"🧀",لبن:"🥛",زبدة:"🧈",قشطة:"🫙",طماطم:"🍅",خيار:"🥒",بطاط:"🥔",تفاح:"🍎",موز:"🍌",
  ليمون:"🍋",بصل:"🧅",ثوم:"🧄",جزر:"🥕",فلفل:"🫑",خس:"🥬",دجاج:"🍗",لحم:"🥩",سمك:"🐟",تونة:"🐟",أرز:"🍚",معكرونة:"🍝",
  طحين:"🌾",دقيق:"🌾",سكر:"🍬",ملح:"🧂",زيت:"🫙",طحينة:"🫙",حمص:"🫘",عدس:"🫘",قهوة:"☕",شاي:"🍵",ماء:"💧",عصير:"🧃",
  شوكولات:"🍫",بسكويت:"🍪",كعك:"🎂",آيس:"🍦",صابون:"🧼",شامبو:"🧴",مناديل:"🧻",حفاض:"👶",
  // Dairy
  milk:"🥛",leche:"🥛",llet:"🥛",butter:"🧈",mantequilla:"🧈",
  mantega:"🧈",cheese:"🧀",queso:"🧀",formatge:"🧀",yogurt:"🥛",
  yogur:"🥛",iogurt:"🥛",cream:"🫙",nata:"🫙",egg:"🥚",eggs:"🥚",
  huevo:"🥚",huevos:"🥚",ou:"🥚",ous:"🥚",
  // Bread & Bakery
  bread:"🍞",pan:"🍞",pa:"🍞",baguette:"🥖",croissant:"🥐",
  brioche:"🥐",toast:"🍞",tostada:"🍞",flour:"🌾",harina:"🌾",
  farina:"🌾",
  // Fruit
  apple:"🍎",manzana:"🍎",poma:"🍎",banana:"🍌",plátano:"🍌",
  plàtan:"🍌",orange:"🍊",naranja:"🍊",taronja:"🍊",
  mandarin:"🍊",mandarina:"🍊",mandarines:"🍊",lemon:"🍋",
  limón:"🍋",llimona:"🍋",strawberry:"🍓",fresa:"🍓",
  maduixa:"🍓",grape:"🍇",grapes:"🍇",uva:"🍇",uvas:"🍇",
  raïm:"🍇",watermelon:"🍉",sandía:"🍉",síndria:"🍉",
  melon:"🍈",melón:"🍈",meló:"🍈",peach:"🍑",melocotón:"🍑",
  préssec:"🍑",pear:"🍐",pera:"🍐",cherry:"🍒",cereza:"🍒",
  cirera:"🍒",mango:"🥭",pineapple:"🍍",piña:"🍍",
  pinya:"🍍",kiwi:"🥝",fig:"🍈",higo:"🍈",figa:"🍈",
  pomelo:"🍊",avocado:"🥑",aguacate:"🥑",alvocat:"🥑",
  // Vegetables
  tomato:"🍅",tomate:"🍅",tomàquet:"🍅",potato:"🥔",
  patata:"🥔",patates:"🥔",onion:"🧅",cebolla:"🧅",
  ceba:"🧅",garlic:"🧄",ajo:"🧄",all:"🧄",carrot:"🥕",
  zanahoria:"🥕",pastanaga:"🥕",pepper:"🫑",pimiento:"🫑",
  pebre:"🫑",cucumber:"🥒",pepino:"🥒",cogombre:"🥒",
  zucchini:"🥒",calabacín:"🥒",carbassó:"🥒",eggplant:"🍆",
  berenjena:"🍆",albergínia:"🍆",broccoli:"🥦",brócoli:"🥦",
  bròquil:"🥦",lettuce:"🥬",lechuga:"🥬",enciam:"🥬",
  spinach:"🥬",espinaca:"🥬",espinacs:"🥬",mushroom:"🍄",
  champiñon:"🍄",bolet:"🍄",seta:"🍄",corn:"🌽",maíz:"🌽",
  blat:"🌽",asparagus:"🥦",espárrago:"🥦",esparrec:"🥦",
  celery:"🥬",apio:"🥬",api:"🥬",leek:"🥬",puerro:"🥬",
  porro:"🥬",cauliflower:"🥦",coliflor:"🥦",
  // Meat & Fish
  chicken:"🍗",pollo:"🍗",pollastre:"🍗",beef:"🥩",carne:"🥩",
  vedella:"🥩",veal:"🥩",ternera:"🥩",pork:"🥩",cerdo:"🥩",
  porc:"🥩",lamb:"🥩",cordero:"🥩",xai:"🥩",
  sausage:"🌭",salchicha:"🌭",salsitxa:"🌭",chorizo:"🌭",
  ham:"🥩",jamón:"🥩",pernil:"🥩",bacon:"🥓",
  fish:"🐟",pescado:"🐟",peix:"🐟",salmon:"🐟",salmón:"🐟",
  tuna:"🐟",atún:"🐟",tonyina:"🐟",shrimp:"🦐",
  gamba:"🦐",gambas:"🦐",squid:"🦑",calamar:"🦑",
  mussels:"🦪",mejillones:"🦪",musclos:"🦪",
  // Pantry
  rice:"🍚",arroz:"🍚",arròs:"🍚",pasta:"🍝",
  noodles:"🍝",fideos:"🍝",fideus:"🍝",lentils:"🫘",
  lenteja:"🫘",llenties:"🫘",chickpeas:"🫘",garbanzo:"🫘",
  cigró:"🫘",beans:"🫘",judía:"🫘",mongeta:"🫘",
  oil:"🫙",aceite:"🫙",oli:"🫙",vinegar:"🫙",
  vinagre:"🫙",sugar:"🍬",azúcar:"🍬",sucre:"🍬",
  salt:"🧂",sal:"🧂",pepper_spice:"🧂",pimienta:"🧂",
  tomato_sauce:"🥫",tomate_frito:"🥫",sofregit:"🥫",
  can:"🥫",lata:"🥫",conserva:"🥫",broth:"🍲",
  caldo:"🍲",brou:"🍲",honey:"🍯",miel:"🍯",mel:"🍯",
  jam:"🍯",mermelada:"🍯",melmelada:"🍯",
  // Drinks
  water:"💧",agua:"💧",aigua:"💧",juice:"🧃",zumo:"🧃",
  suc:"🧃",soda:"🥤",refresco:"🥤",coffee:"☕",café:"☕",
  cafè:"☕",tea:"🍵",té:"🍵",te:"🍵",beer:"🍺",
  cerveza:"🍺",cervesa:"🍺",wine:"🍷",vino:"🍷",vi:"🍷",
  milk_drink:"🥛",horchata:"🥛",
  // Snacks & Sweets
  chocolate:"🍫",chips:"🥔",crisps:"🥔",patatas_fritas:"🥔",
  cookies:"🍪",galleta:"🍪",galeta:"🍪",cake:"🎂",
  tarta:"🎂",pastís:"🎂",ice_cream:"🍦",helado:"🍦",
  gelat:"🍦",candy:"🍬",caramelo:"🍬",caramel:"🍬",
  cereal:"🥣",granola:"🥣",nuts:"🥜",frutos_secos:"🥜",
  fruits_secs:"🥜",almond:"🥜",almendra:"🥜",ametlla:"🥜",
  // Frozen & Prepared
  pizza:"🍕",soup:"🍲",sopa:"🍲",frozen:"🧊",
  congelado:"🧊",congelat:"🧊",
  // Dairy alternatives
  tofu:"🥡",soy:"🫘",soja:"🫘",
  // Household
  soap:"🧼",jabón:"🧼",sabó:"🧼",shampoo:"🧴",
  conditioner:"🧴",paper:"🧻",toilet:"🧻",papel:"🧻",
  paper_wc:"🧻",kitchen_roll:"🧻",cleaning:"🧹",
  limpiador:"🧹",detergent:"🫧",detergente:"🫧",
  bleach:"🫧",lejía:"🫧",lleixiu:"🫧",
  // Baby & Health
  diapers:"👶",pañal:"👶",bolquer:"👶",
  // Misc
  cafe:"☕",bread_roll:"🥖",pa_de_motlle:"🍞",
};

export function getEmoji(name) {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(EMOJIS)) {
    if (lower.includes(k)) return v;
  }
  return "🛒";
}


// Kind-aware emoji: travel words first, then the food map for shopping.
export function getEmojiFor(name, kind = "shopping") {
  if (kind === "notes") return KINDS.notes.emoji;
  if (kind === "expenses") return categoryOf(guessCategory(name)).emoji;
  const lower = " " + name.toLowerCase() + " ";
  if (kind === "travel") {
    // Whole-word matching so "cargador" isn't read as "car". Keys of 4+
    // letters also match as a word prefix (ticket → tickets); phrases match as-is.
    const words = lower.trim().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    for (const [k, v] of Object.entries(TRAVEL_EMOJIS)) {
      if (/[^\p{L}\p{N}]/u.test(k)) { if (lower.includes(k)) return v; continue; }
      if (words.some(w => w === k || (k.length >= 4 && w.startsWith(k)))) return v;
    }
    return KINDS.travel.emoji;
  }
  return getEmoji(name);
}
