import type { Language } from "../../lib/i18n";
const copy = {
  intro: ["Choose all three colours in one place. See the complete outfit update as you go.","Kies alle drie kleuren op één plek. Bekijk de volledige outfit terwijl je kiest.","Choisissez les trois couleurs au même endroit et voyez la tenue évoluer.","Wähle alle drei Farben an einem Ort und sieh dein Outfit direkt."],
  adjust: ["Choose which garment to start with. Matching choices narrow automatically; if needed, later colours adjust.","Kies met welk kledingstuk je begint. De passende keuzes worden automatisch beperkt; latere kleuren passen zich zo nodig aan.","Choisissez la pièce de départ. Les options compatibles se précisent et les couleurs suivantes s’ajustent si nécessaire.","Wähle das erste Kleidungsstück. Passende Optionen werden eingegrenzt; spätere Farben passen sich bei Bedarf an."],
  anchor: ["Start with","Begin met","Commencer par","Beginnen mit"],
  palette: ["Your palette","Jouw palet","Votre palette","Deine Palette"],
  presetClassic:["Classic contrast","Klassiek contrast","Contraste classique","Klassischer Kontrast"],
  presetWarm:["Warm tones","Warme tinten","Tons chauds","Warme Töne"],
  presetMono:["Monochrome","Monochroom","Monochrome","Monochrom"],
  presetTitle:["Ready-made palettes","Kant-en-klare paletten","Palettes à essayer","Fertige Farbpaletten"],
  guidance:["These colours belong to a curated combination. Use them as a starting point and adjust to your preferences, fabrics and lighting.","Deze kleuren behoren tot een samengestelde combinatie. Gebruik ze als uitgangspunt en pas ze aan je voorkeuren, stoffen en licht aan.","Ces couleurs font partie d’une combinaison sélectionnée. Adaptez-la à vos goûts, tissus et éclairage.","Diese Farben gehören zu einer kuratierten Kombination. Passe sie an Vorlieben, Stoffe und Licht an."],
} as const;
const index:Record<Language,number>={en:0,nl:1,fr:2,de:3};
export function studioText(language:Language,key:keyof typeof copy){return copy[key][index[language]];}
