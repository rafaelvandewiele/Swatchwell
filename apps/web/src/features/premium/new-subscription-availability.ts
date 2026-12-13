import type { Language } from "../../lib/i18n";

// Review-only free-first candidate. The server independently refuses ALL new
// checkout requests. Change this constant only alongside the coordinated,
// tested server-side billing release; never use it as an authorization check.
export const NEW_SUBSCRIPTIONS_AVAILABLE:boolean=false;
export const newSubscriptionCopy:Record<Language,{paused:string;existing:string;short:string}> = {
  en:{paused:"New Premium subscriptions are temporarily unavailable. You can use the free wardrobe, colour analysis and outfit generator.",existing:"Existing Premium members can continue using their features and manage their subscriptions.",short:"New subscriptions paused"},
  nl:{paused:"Nieuwe Premium-abonnementen zijn tijdelijk niet beschikbaar. Je kunt de gratis garderobe, kleuranalyse en outfitgenerator gebruiken.",existing:"Bestaande Premium-leden kunnen hun functies blijven gebruiken en hun abonnement beheren.",short:"Nieuwe abonnementen gepauzeerd"},
  fr:{paused:"Les nouveaux abonnements Premium sont temporairement indisponibles. Utilisez gratuitement la garde-robe, l’analyse couleur et la création de tenues.",existing:"Les membres Premium actuels conservent leurs fonctionnalités et peuvent gérer leur abonnement.",short:"Nouveaux abonnements suspendus"},
  de:{paused:"Neue Premium-Abonnements sind vorübergehend nicht verfügbar. Garderobe, Farbanalyse und Outfitvorschläge kannst du kostenlos nutzen.",existing:"Bestehende Premium-Mitglieder behalten ihre Funktionen und können ihr Abonnement verwalten.",short:"Neue Abonnements pausiert"}
};

/** Preserve the existing member portal independently of new sales. The
 * supplied role and entitlements are presentation only; authorization
 * remains at the existing verified account and server boundaries. */
export function subscriptionActions(role:string,premium:boolean,manageExisting:boolean,newSales=NEW_SUBSCRIPTIONS_AVAILABLE){
  return {
    subscribe:newSales&&role!=="admin"&&!premium&&!manageExisting,
    manage:role!=="admin"&&(premium||manageExisting),
  };
}
