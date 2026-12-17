import type { Language } from "../../lib/i18n";
import { localized } from "./legal-copy";

// These values are intended to be public on an APPROVED production site,
// but are not committed as residential/contact information to the public
// repository or injected into preview builds. Never put secrets in VITE_ vars.
type Details = Record<"name"|"legalForm"|"address"|"enterpriseNumber"|"vatNumber"|"email"|"phone"|"privacyContact"|"effectiveDate"|"regions"|"transfers"|"retention"|"deviceStorage"|"withdrawalFunction"|"tax",string>;
type LegalEnvironment = Readonly<Record<string,unknown>>;
const read = (env:LegalEnvironment,key:string):string => typeof env[key]==="string" ? (env[key] as string).trim() : "";
export function readLegalDetails(env:LegalEnvironment):Details{
  const contact=read(env,"VITE_LEGAL_CONTACT_EMAIL")||"swatchwell@veyca.dev";
  const email=/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(contact)?contact:"";
  return {
    name:read(env,"VITE_LEGAL_OPERATOR_NAME"),
    legalForm:read(env,"VITE_LEGAL_OPERATOR_FORM"),
    address:read(env,"VITE_LEGAL_OPERATOR_ADDRESS"),
    enterpriseNumber:read(env,"VITE_LEGAL_ENTERPRISE_NUMBER"),
    vatNumber:read(env,"VITE_LEGAL_VAT_NUMBER"),
    email,
    phone:read(env,"VITE_LEGAL_OPERATOR_PHONE"),
    privacyContact:email,
    effectiveDate:read(env,"VITE_LEGAL_EFFECTIVE_DATE"),
    regions:"Supabase: eu-west-1",
    transfers:read(env,"VITE_LEGAL_TRANSFER_DETAILS"),
    retention:read(env,"VITE_LEGAL_RETENTION_DETAILS"),
    deviceStorage:read(env,"VITE_LEGAL_STORAGE_REVIEW"),
    withdrawalFunction:read(env,"VITE_LEGAL_WITHDRAWAL_URL"),
    tax:read(env,"VITE_LEGAL_TAX_DETAILS")
  };
}
export const LEGAL_DETAILS=readLegalDetails(import.meta.env);

// The project owner approved publication of this revision on 12 December 2026.
export function legalPoliciesPublished(details: Details = LEGAL_DETAILS): boolean {
  const { address, effectiveDate, email, name } = details;
  if (!name || !address || !email || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) return false;
  const parsed = new Date(`${effectiveDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== effectiveDate) return false;
  const publicationDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Brussels" }).format(new Date());
  return effectiveDate <= publicationDay;
}
export const LEGAL_TEXT_REVISION="2026-12-08";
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
    "Primary database region",
    "Primaire databaseregio",
    "Région principale de la base de données",
    "Primäre Datenbankregion"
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
// Empty registration numbers are deliberately omitted, not represented as a
// claimed exemption. Only the operator's confirmed fields can be displayed.
export function visibleLegalFields(fields:readonly LegalField[],details:Details=LEGAL_DETAILS):LegalField[]{
  return [...new Set(fields)].filter(field=>details[field].trim().length>0);
}
export function legalFieldLabel(key:LegalField,language:Language):string{return localized(labels[key],language);}
export const LEGAL_REVIEW_COMPLETE=false;
// Commercial compliance remains a separate checklist from publication of the policy text.
export function legalReady():boolean{return LEGAL_REVIEW_COMPLETE && Object.values(LEGAL_DETAILS).every(value=>value.trim().length>0);}
