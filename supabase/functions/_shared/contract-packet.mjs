// Candidate only: does not send email or enable billing.
import snapshot from "./contract-policy-2026-12-08.mjs";
const languages=["en","nl","fr","de"];
const kinds=["terms","subscription","notice","acceptable","privacy","cookies"];
const localizedFields=["tax","paymentMethods","compatibility","transfers","retention","deviceStorage"];
const fields=["name","legalForm","address","enterpriseNumber","vatStatus","vatNumber","email","phone","effectiveDate","approvalRevision",...localizedFields];
const exact=(x,keys)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const single=(x,max=400)=>typeof x==="string"&&x===x.trim()&&x.length>0&&x.length<=max&&!/[\u0000-\u001f\u007f]/.test(x)&&!/(?:\bTBD\b|\bTODO\b|NOT CONFIRMED|PLACEHOLDER)/i.test(x);
function validNumber(x){return typeof x==="string"&&/^[01]\d{9}$/.test(x)&&97-(Number(x.slice(0,8))%97)===Number(x.slice(8));}
function validDate(value,now){if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(now))return false;const parsed=Date.parse(value+"T00:00:00Z");return Number.isFinite(parsed)&&new Date(parsed).toISOString().slice(0,10)===value&&parsed<=now;}
function validLocalized(x){return exact(x,languages)&&languages.every(l=>single(x[l],4000));}
export const CONTRACT_POLICY_REVISION=snapshot.revision;
export function validateContractProfile(profile,now=Date.now()){
  if(!exact(profile,fields)||profile.approvalRevision!==CONTRACT_POLICY_REVISION||!["name","legalForm","address"].every(k=>single(profile[k]))||!validNumber(profile.enterpriseNumber)||!validDate(profile.effectiveDate,now)||!single(profile.email,254)||!/^\S+@[^\s@]+\.[A-Za-z]{2,}$/.test(profile.email)||!single(profile.phone,40)||!/^\+?[0-9 ()-]{6,40}$/.test(profile.phone)||!localizedFields.every(k=>validLocalized(profile[k])))return false;
  if(profile.vatStatus==="registered")return profile.vatNumber==="BE"+profile.enterpriseNumber;
  return profile.vatStatus==="not-applicable-confirmed"&&profile.vatNumber==="";
}
const labels={
 en:["Swatchwell Premium — pre-contract information","Effective date","Policy revision","Contracting business","Belgian enterprise number","VAT identification","VAT identification not applicable (as confirmed by the operator)","Standard recurring price: EUR 2.99 per month, until cancelled.","Tax and total price","Accepted payment methods","Compatibility and functionality","Transfer safeguards","Retention","Device storage","Online withdrawal"],
 nl:["Swatchwell Premium — precontractuele informatie","Ingangsdatum","Versie van de voorwaarden","Contracterende onderneming","Belgisch ondernemingsnummer","Btw-identificatie","Btw-identificatie niet van toepassing (zoals bevestigd door de uitbater)","Standaard terugkerende prijs: EUR 2,99 per maand, tot opzegging.","Belasting en totaalprijs","Aanvaarde betaalmethoden","Compatibiliteit en functionaliteit","Doorgiftewaarborgen","Bewaring","Apparaatopslag","Online herroeping"],
 fr:["Swatchwell Premium — informations précontractuelles","Date d’entrée en vigueur","Version des conditions","Entreprise contractante","Numéro d’entreprise belge","Identification TVA","Identification TVA non applicable (selon la confirmation de l’exploitant)","Prix récurrent standard : 2,99 EUR par mois, jusqu’à résiliation.","Taxes et prix total","Moyens de paiement acceptés","Compatibilité et fonctionnalités","Garanties de transfert","Conservation","Stockage sur appareil","Rétractation en ligne"],
 de:["Swatchwell Premium — vorvertragliche Informationen","Gültig ab","Fassung der Bedingungen","Vertragsschließendes Unternehmen","Belgische Unternehmensnummer","USt-Identifikation","USt-Identifikation nicht anwendbar (vom Betreiber bestätigt)","Regulärer wiederkehrender Preis: 2,99 EUR pro Monat bis zur Kündigung.","Steuern und Gesamtpreis","Akzeptierte Zahlungsmittel","Kompatibilität und Funktionen","Transfergarantien","Aufbewahrung","Gerätespeicherung","Online-Widerruf"]
};
export function contractPolicyDocument(kind,language){
  if(!kinds.includes(kind)||!languages.includes(language))return null;
  const i=languages.indexOf(language),doc=snapshot.documents[kind];
  return {title:doc.title[i],intro:doc.intro[i],sections:doc.sections.map(s=>({id:s.id,title:s.title[i],body:s.body[i]}))};
}
export async function buildContractPacket(profile,language,now=Date.now()){
  if(!languages.includes(language)||!validateContractProfile(profile,now))throw new Error("contract_profile_unverified");
  const c=labels[language];
  const lines=[c[0],c[2]+": "+CONTRACT_POLICY_REVISION,c[1]+": "+profile.effectiveDate,"",c[3],profile.name,profile.legalForm,profile.address,c[4]+": "+profile.enterpriseNumber,c[5]+": "+(profile.vatStatus==="registered"?profile.vatNumber:c[6]),profile.email,profile.phone,"",c[7],...localizedFields.map((k,i)=>c[8+i]+": "+profile[k][language]),c[14]+": https://swatchwell.app/withdraw","https://consumentenombudsdienst.be/"];
  for(const kind of kinds){const doc=contractPolicyDocument(kind,language);lines.push("",doc.title,doc.intro);for(const section of doc.sections)lines.push("",section.title,section.body);}
  const text=lines.join("\n")+"\n",bytes=new TextEncoder().encode(text);
  if(bytes.length>100000)throw new Error("contract_packet_too_large");
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  return {revision:CONTRACT_POLICY_REVISION,language,sha256:Array.from(digest,x=>x.toString(16).padStart(2,"0")).join(""),text};
}
