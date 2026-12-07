import { useI18n } from "../../lib/i18n";
import { Icon } from "../../components/Icon";
import { LEGAL_LINKS, getLegalDocument, type LegalKind } from "./legal-copy";
import { LEGAL_DETAILS, legalFieldLabel, legalReady, operatorFields, type LegalField } from "./operator-details";
import "./LegalPage.css";
import { WithdrawalLink } from "./WithdrawalPage";

const ui={
  "en": {
    "draft": "Draft · not effective yet",
    "draftBody": "This policy is being prepared for review. The highlighted information is incomplete, and operational requirements must be verified before commercial publication.",
    "onThis": "On this page",
    "details": "Operator details and required confirmations",
    "missing": "To be completed by operator",
    "other": "Related policies",
    "back": "Back to Swatchwell",
    "authority": "Data Protection Authority (Belgium)",
    "mediation": "Consumer Mediation Service (Belgium)",
    "gdpr": "General Data Protection Regulation",
    "consumer": "Consumer withdrawal information",
    "cookieGuide": "Cookie guidance (Belgium)",
    "date": "Effective date"
  },
  "nl": {
    "draft": "Ontwerp · nog niet van kracht",
    "draftBody": "Dit beleid wordt voorbereid ter beoordeling. De gemarkeerde informatie is onvolledig en operationele vereisten moeten vóór commerciële publicatie worden gecontroleerd.",
    "onThis": "Op deze pagina",
    "details": "Uitbatersgegevens en vereiste bevestigingen",
    "missing": "In te vullen door de uitbater",
    "other": "Gerelateerde policies",
    "back": "Terug naar Swatchwell",
    "authority": "Gegevensbeschermingsautoriteit (België)",
    "mediation": "Consumentenombudsdienst (België)",
    "gdpr": "Algemene verordening gegevensbescherming",
    "consumer": "Informatie over herroepingsrecht",
    "cookieGuide": "Cookierichtlijnen (België)",
    "date": "Ingangsdatum"
  },
  "fr": {
    "draft": "Projet · pas encore en vigueur",
    "draftBody": "Cette politique est en préparation. Les informations signalées sont incomplètes et les exigences opérationnelles doivent être vérifiées avant publication commerciale.",
    "onThis": "Sur cette page",
    "details": "Coordonnées et confirmations nécessaires",
    "missing": "À compléter par l’exploitant",
    "other": "Politiques associées",
    "back": "Retour à Swatchwell",
    "authority": "Autorité de protection des données (Belgique)",
    "mediation": "Service de Médiation pour le Consommateur (Belgique)",
    "gdpr": "Règlement général sur la protection des données",
    "consumer": "Information sur la rétractation",
    "cookieGuide": "Conseils relatifs aux cookies (Belgique)",
    "date": "Date d’entrée en vigueur"
  },
  "de": {
    "draft": "Entwurf · noch nicht in Kraft",
    "draftBody": "Diese Richtlinie wird zur Prüfung vorbereitet. Markierte Angaben fehlen, und operative Anforderungen müssen vor kommerzieller Veröffentlichung geprüft werden.",
    "onThis": "Auf dieser Seite",
    "details": "Betreiberangaben und erforderliche Bestätigungen",
    "missing": "Vom Betreiber zu ergänzen",
    "other": "Weitere Richtlinien",
    "back": "Zurück zu Swatchwell",
    "authority": "Datenschutzbehörde (Belgien)",
    "mediation": "Verbraucherschlichtungsdienst (Belgien)",
    "gdpr": "Datenschutz-Grundverordnung",
    "consumer": "Information zum Widerrufsrecht",
    "cookieGuide": "Cookie-Hinweise (Belgien)",
    "date": "Gültig ab"
  }
} as const;
const extraFields:Record<LegalKind,readonly LegalField[]>={
  privacy:["privacyContact","regions","transfers","retention"],
  terms:[],cookies:["deviceStorage"],subscription:["withdrawalFunction","tax"],acceptable:[],notice:["privacyContact"]
};
export function LegalLinks(){
  const {language}=useI18n();
  return <>{LEGAL_LINKS.map(link=><a key={link.kind} href={link.href}>{getLegalDocument(link.kind,language).title}</a>)}<WithdrawalLink/></>;
}
export default function LegalPage({kind}:{kind:LegalKind}){
  const {language}=useI18n();
  const c=ui[language],doc=getLegalDocument(kind,language);
  const fields=[...operatorFields,...extraFields[kind]];
  return <article className="site-container legal-document">
    <header className="legal-document-header"><a className="site-text-link" href="/"><Icon name="arrow-left"/> {c.back}</a><span className="site-kicker">SWATCHWELL / LEGAL</span><h1>{doc.title}</h1><p>{doc.intro}</p>
      {!legalReady()?<div className="legal-draft" role="note"><strong>{c.draft}</strong><p>{c.draftBody}</p></div>:<small>{c.date}: {LEGAL_DETAILS.effectiveDate}</small>}
    </header>
    <div className="legal-document-layout">
      <aside className="legal-toc"><nav aria-label={c.onThis}><h2>{c.onThis}</h2><ol>{doc.sections.map(section=><li key={section.id}><a href={"#"+section.id}>{section.title}</a></li>)}<li><a href="#operator-details">{c.details}</a></li></ol></nav></aside>
      <div className="legal-document-content">{kind==="subscription"&&<WithdrawalLink className="site-text-link"/>}{doc.sections.map((section,index)=><section id={section.id} key={section.id}><h2><span aria-hidden="true">{String(index+1).padStart(2,"0")}</span>{section.title}</h2>{section.body.split("\n").map((paragraph,i)=><p key={i}>{paragraph}</p>)}</section>)}
        <section id="operator-details"><h2>{c.details}</h2><dl className="legal-details">{fields.map(key=><div key={key}><dt>{legalFieldLabel(key,language)}</dt><dd className={LEGAL_DETAILS[key]?"":"legal-missing"}>{LEGAL_DETAILS[key] || "["+c.missing+"]"}</dd></div>)}</dl></section>
        <div className="legal-reference-links">
          {kind==="privacy"&&<><a href="https://www.gegevensbeschermingsautoriteit.be/">{c.authority}</a><a href="https://eur-lex.europa.eu/eli/reg/2016/679/oj">{c.gdpr}</a></>}
          {kind==="cookies"&&<a href="https://www.gegevensbeschermingsautoriteit.be/professioneel/thema-s/internet/cookies">{c.cookieGuide}</a>}
          {(kind==="terms"||kind==="subscription"||kind==="notice")&&<><a href="https://consumentenombudsdienst.be/">{c.mediation}</a><a href="https://economie.fgov.be/nl/themas/verkoop/reglementering/herroepingstermijnen/herroepingsrecht-bij-aankoop">{c.consumer}</a></>}
        </div>
      </div>
    </div>
    <nav className="legal-related" aria-label={c.other}><h2>{c.other}</h2>{LEGAL_LINKS.filter(link=>link.kind!==kind).map(link=><a key={link.kind} href={link.href}>{getLegalDocument(link.kind,language).title} <Icon name="arrow-up-right"/></a>)}</nav>
  </article>;
}
