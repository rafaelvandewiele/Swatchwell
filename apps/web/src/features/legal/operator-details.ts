import type { Language } from "../../lib/i18n";
import { localized } from "./legal-copy";

// The authorised operator fills and verifies these values. Do not guess.
export const LEGAL_DETAILS: Record<"name"|"legalForm"|"address"|"enterpriseNumber"|"vatNumber"|"email"|"phone"|"privacyContact"|"effectiveDate"|"regions"|"transfers"|"retention"|"deviceStorage"|"withdrawalFunction"|"tax",string> = {
  "name": "Rafael Van de Wiele",
  "legalForm": "",
  "address": "Stas de Richellelaan 27, 9820 Merelbeke-Melle, Belgium",
  "enterpriseNumber": "",
  "vatNumber": "",
  "email": "swatchwell@veyca.dev",
  "phone": "",
  "privacyContact": "",
  "effectiveDate": "",
  "regions": "",
  "transfers": "",
  "retention": "",
  "deviceStorage": "",
  "withdrawalFunction": "",
  "tax": ""
};
export type LegalField=keyof typeof LEGAL_DETAILS;
const labels={
  "name": [
    "Legal name",
    "Juridische naam",
    "Nom légal",
    "Rechtsname"
  ],
  "legalForm": ["Legal form","Rechtsvorm","Forme juridique","Rechtsform"],
  "address": [
    "Establishment / registered address",
    "Vestigingsadres / maatschappelijke zetel",
    "Adresse d’établissement / siège",
    "Niederlassung / eingetragene Anschrift"
  ],
  "enterpriseNumber": [
    "Belgian enterprise number (CBE/KBO)",
    "Belgisch ondernemingsnummer (KBO)",
    "Numéro d’entreprise belge (BCE)",
    "Belgische Unternehmensnummer (ZDU)"
  ],
  "vatNumber": [
    "VAT identification or confirmed non-applicability",
    "Btw-identificatie of bevestigde niet-toepasselijkheid",
    "Identification TVA ou non-applicabilité confirmée",
    "USt-Identifikation oder bestätigte Nichtanwendbarkeit"
  ],
  "email": [
    "Support and legal contact email",
    "Support- en juridisch contactmailadres",
    "E-mail assistance et juridique",
    "Support- und Rechtskontakt-E-Mail"
  ],
  "phone": [
    "Telephone",
    "Telefoonnummer",
    "Téléphone",
    "Telefon"
  ],
  "privacyContact": [
    "Privacy contact / DPO if applicable",
    "Privacycontact / DPO indien van toepassing",
    "Contact confidentialité / DPO si applicable",
    "Datenschutzkontakt / DSB falls erforderlich"
  ],
  "effectiveDate": [
    "Effective date",
    "Ingangsdatum",
    "Date d’entrée en vigueur",
    "Gültig ab"
  ],
  "regions": [
    "Verified hosting and processor locations",
    "Gecontroleerde hosting- en verwerkerslocaties",
    "Localisations vérifiées des prestataires",
    "Geprüfte Hosting- und Verarbeitungsstandorte"
  ],
  "transfers": [
    "Transfer safeguards and access to copies",
    "Doorgiftewaarborgen en toegang tot kopieën",
    "Garanties de transfert et accès aux copies",
    "Transfergarantien und Zugang zu Kopien"
  ],
  "retention": [
    "Verified retention and backup deletion schedule",
    "Gecontroleerde bewaar- en back-upverwijderingstermijnen",
    "Durées vérifiées de conservation et sauvegardes",
    "Geprüfte Aufbewahrungs- und Backup-Löschfristen"
  ],
  "deviceStorage": [
    "Verified cookie/device storage inventory and expiry",
    "Gecontroleerde cookie-/opslaginventaris en verval",
    "Inventaire vérifié du stockage et expiration",
    "Geprüftes Cookie-/Speicherinventar und Ablauf"
  ],
  "withdrawalFunction": [
    "Live online withdrawal function URL",
    "URL van werkende online herroepingsfunctie",
    "URL de la fonction de rétractation en ligne",
    "URL der funktionsfähigen Online-Widerrufsfunktion"
  ],
  "tax": [
    "Verified total price / tax treatment",
    "Gecontroleerde totaalprijs / fiscale behandeling",
    "Prix total / traitement fiscal vérifiés",
    "Geprüfter Gesamtpreis / Steuerbehandlung"
  ]
} as const;
export const operatorFields=["name","legalForm","address","enterpriseNumber","vatNumber","email","phone"] as const satisfies readonly LegalField[];
export function legalFieldLabel(key:LegalField,language:Language):string{return localized(labels[key],language);}
export const LEGAL_REVIEW_COMPLETE=false;
// Flip only after docs/legal-release-checklist.md is completed and approved.
export function legalReady():boolean{return LEGAL_REVIEW_COMPLETE && Object.values(LEGAL_DETAILS).every(value=>value.trim().length>0);}
