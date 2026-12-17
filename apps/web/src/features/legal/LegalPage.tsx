import { useI18n } from "../../lib/i18n";
import { Icon } from "../../components/Icon";
import { LEGAL_LINKS, getLegalDocument, type LegalKind } from "./legal-copy";
import { LEGAL_DETAILS, LEGAL_TEXT_REVISION, legalFieldLabel, legalPoliciesPublished, operatorFields, visibleLegalFields, type LegalField } from "./operator-details";
import {WithdrawalLink} from "./WithdrawalPage";
import {PrivacySettingsLink} from "../../components/DevicePrivacy";
import "./LegalPage.css";

const ui={
  "en": {
    "draft": "Draft · not effective yet",
    "draftBody": "These proposed policies are available for review. The effective version and remaining operational and statutory details have not yet been approved.",
    "onThis": "On this page",
    "details": "Operator and contact details",
    "other": "Related policies",
    "back": "Back to Swatchwell",
    "authority": "Data Protection Authority (Belgium)",
    "mediation": "Consumer Mediation Service (Belgium)",
    "gdpr": "General Data Protection Regulation",
    "consumer": "Consumer withdrawal information",
    "cookieGuide": "Cookie guidance (Belgium)",
    "date": "Effective date",
    "version": "Version"
  },
  "nl": {
    "draft": "Ontwerp · nog niet van kracht",
    "draftBody": "Deze voorgestelde teksten zijn beschikbaar ter beoordeling. De ingangsversie en resterende operationele en wettelijke gegevens zijn nog niet goedgekeurd.",
    "onThis": "Op deze pagina",
    "details": "Uitbater en contactgegevens",
    "other": "Gerelateerde policies",
    "back": "Terug naar Swatchwell",
    "authority": "Gegevensbeschermingsautoriteit (België)",
    "mediation": "Consumentenombudsdienst (België)",
    "gdpr": "Algemene verordening gegevensbescherming",
    "consumer": "Informatie over herroepingsrecht",
    "cookieGuide": "Cookierichtlijnen (België)",
    "date": "Ingangsdatum",
    "version": "Versie"
  },
  "fr": {
    "draft": "Projet · pas encore en vigueur",
    "draftBody": "Ces textes sont proposés pour examen. La version applicable et les dernières informations légales et opérationnelles n’ont pas encore été approuvées.",
    "onThis": "Sur cette page",
    "details": "Exploitant et coordonnées",
    "other": "Politiques associées",
    "back": "Retour à Swatchwell",
    "authority": "Autorité de protection des données (Belgique)",
    "mediation": "Service de Médiation pour le Consommateur (Belgique)",
    "gdpr": "Règlement général sur la protection des données",
    "consumer": "Information sur la rétractation",
    "cookieGuide": "Conseils relatifs aux cookies (Belgique)",
    "date": "Date d’entrée en vigueur",
    "version": "Version"
  },
  "de": {
    "draft": "Entwurf · noch nicht in Kraft",
    "draftBody": "Diese vorgeschlagenen Texte stehen zur Prüfung bereit. Die wirksame Fassung und ausstehenden gesetzlichen und betrieblichen Angaben sind noch nicht freigegeben.",
    "onThis": "Auf dieser Seite",
    "details": "Betreiber und Kontaktdaten",
    "other": "Weitere Richtlinien",
    "back": "Zurück zu Swatchwell",
    "authority": "Datenschutzbehörde (Belgien)",
    "mediation": "Verbraucherschlichtungsdienst (Belgien)",
    "gdpr": "Datenschutz-Grundverordnung",
    "consumer": "Information zum Widerrufsrecht",
    "cookieGuide": "Cookie-Hinweise (Belgien)",
    "date": "Gültig ab",
    "version": "Fassung"
  }
} as const;
const extraFields:Record<LegalKind,readonly LegalField[]>={
  privacy:["regions","transfers","retention"],
  terms:[],cookies:["deviceStorage"],subscription:["withdrawalFunction","tax"],acceptable:[],notice:[]
};
export function LegalLinks(){
  const {language}=useI18n();
  return <>{LEGAL_LINKS.map(link=><a key={link.kind} href={link.href}>{getLegalDocument(link.kind,language).title}</a>)}<WithdrawalLink/><PrivacySettingsLink/></>;
}
export default function LegalPage({kind}:{kind:LegalKind}){
  const {language}=useI18n();
  const c=ui[language],doc=getLegalDocument(kind,language);
  const fields=visibleLegalFields([...operatorFields,...extraFields[kind]]);
  return <article className="site-container legal-document">
    <header className="legal-document-header"><a className="site-text-link" href="/"><Icon name="arrow-left"/> {c.back}</a><span className="site-kicker">SWATCHWELL / LEGAL</span><h1>{doc.title}</h1><p>{doc.intro}</p>
      {!legalPoliciesPublished()?<div className="legal-draft" role="note"><strong>{c.draft} · {LEGAL_TEXT_REVISION}</strong><p>{c.draftBody}</p></div>:<small>{c.date} · <time dateTime={LEGAL_DETAILS.effectiveDate}>{LEGAL_DETAILS.effectiveDate}</time> · {c.version} {LEGAL_TEXT_REVISION}</small>}
    </header>
    <div className="legal-document-layout">
      <aside className="legal-toc"><nav aria-label={c.onThis}><h2>{c.onThis}</h2><ol>{doc.sections.map(section=><li key={section.id}><a href={"#"+section.id}>{section.title}</a></li>)}<li><a href="#operator-details">{c.details}</a></li></ol></nav></aside>
      <div className="legal-document-content">{kind==="subscription"&&<WithdrawalLink className="site-button"/>}{doc.sections.map((section,index)=><section id={section.id} key={section.id}><h2><span aria-hidden="true">{String(index+1).padStart(2,"0")}</span>{section.title}</h2>{section.body.split("\n").map((paragraph,i)=><p key={i}>{paragraph}</p>)}</section>)}
        <section id="operator-details"><h2>{c.details}</h2><dl className="legal-details">{fields.map(key=><div key={key}><dt>{legalFieldLabel(key,language)}</dt><dd>{key==="email"?<a href={"mailto:"+LEGAL_DETAILS.email}>{LEGAL_DETAILS.email}</a>:LEGAL_DETAILS[key]}</dd></div>)}</dl></section>
        <div className="legal-reference-links">
          {kind==="privacy"&&<><a href="https://www.gegevensbeschermingsautoriteit.be/">{c.authority}</a><a href="https://eur-lex.europa.eu/eli/reg/2016/679/oj">{c.gdpr}</a></>}
          {kind==="cookies"&&<><PrivacySettingsLink/><a href="https://www.gegevensbeschermingsautoriteit.be/professioneel/thema-s/internet/cookies">{c.cookieGuide}</a></>}
          {(kind==="privacy"||kind==="cookies")&&<><a href="https://www.cloudflare.com/privacypolicy/">Cloudflare</a><a href="https://supabase.com/privacy">Supabase</a><a href="https://stripe.com/privacy">Stripe</a><a href="https://resend.com/legal/privacy-policy">Resend</a></>}
          {(kind==="terms"||kind==="subscription"||kind==="notice")&&<><a href="https://consumentenombudsdienst.be/">{c.mediation}</a><a href="https://economie.fgov.be/nl/themas/verkoop/reglementering/herroepingstermijnen/herroepingsrecht-bij-aankoop">{c.consumer}</a></>}
        </div>
      </div>
    </div>
    <nav className="legal-related" aria-label={c.other}><h2>{c.other}</h2>{LEGAL_LINKS.filter(link=>link.kind!==kind).map(link=><a key={link.kind} href={link.href}>{getLegalDocument(link.kind,language).title} <Icon name="arrow-up-right"/></a>)}</nav>
  </article>;
}
