import {useEffect,useRef,useState} from "react";
import {verifiedAccountToken} from "@swatchwell/shared";
import {supabase,accountDataClient} from "../../lib/supabase";
import {useI18n} from "../../lib/i18n";
import {parseContractCases,validEvidenceReference,type ContractCase} from "./contract-review-model";
import "./WithdrawalReviewPanel.css";

export const contractReviewEnabled=import.meta.env.VITE_CONTRACT_REVIEW_ENABLED==="true";
const copy={
 en:{title:"Contract confirmation incidents",open:"Open contract queue",hide:"Close",refresh:"Refresh",more:"Load more",empty:"No open incidents.",error:"The queue is unavailable or changed. Refresh and retry.",loading:"Loading…",received:"Recorded (UTC)",reference:"Provider reference",email:"Original recipient",mode:"Environment",live:"Live",test:"Sandbox",state:"Status",unconfirmed:"Delivery not confirmed",delayed:"Delivery delayed",failed:"Delivery failed",unverified_payment:"Payment confirmation could not be verified",evidence:"Internal evidence reference",resolve:"Record manual resolution",confirm:"Only confirm after independently verifying the payment and providing the required durable contract confirmation through a verified route. Keep the evidence in the restricted operator record. This action neither sends email nor changes subscriptions or payments.",note:"Resolve the oldest cases first. Provider delivery status is not changed by manual follow-up."},
 nl:{title:"Contractbevestigingen: opvolging",open:"Contractwachtrij openen",hide:"Sluiten",refresh:"Vernieuwen",more:"Meer laden",empty:"Geen openstaande incidenten.",error:"De wachtrij is niet beschikbaar of is gewijzigd. Vernieuw en probeer opnieuw.",loading:"Laden…",received:"Geregistreerd (UTC)",reference:"Providerreferentie",email:"Oorspronkelijke ontvanger",mode:"Omgeving",live:"Productie",test:"Sandbox",state:"Status",unconfirmed:"Bezorging niet bevestigd",delayed:"Bezorging vertraagd",failed:"Bezorging mislukt",unverified_payment:"Betaalbevestiging kon niet worden geverifieerd",evidence:"Interne bewijsreferentie",resolve:"Manuele afhandeling registreren",confirm:"Bevestig alleen nadat je de betaling onafhankelijk hebt gecontroleerd en de vereiste duurzame contractbevestiging via een geverifieerd kanaal hebt bezorgd. Bewaar het bewijs in het afgeschermde beheerdossier. Deze actie verstuurt geen e-mail en wijzigt geen abonnementen of betalingen.",note:"Behandel de oudste gevallen eerst. Manuele opvolging verandert de bezorgstatus van de provider niet."},
 fr:{title:"Incidents de confirmation du contrat",open:"Ouvrir la file des contrats",hide:"Fermer",refresh:"Actualiser",more:"Charger plus",empty:"Aucun incident ouvert.",error:"La file est indisponible ou a changé. Actualisez et réessayez.",loading:"Chargement…",received:"Enregistré (UTC)",reference:"Référence prestataire",email:"Destinataire initial",mode:"Environnement",live:"Production",test:"Sandbox",state:"État",unconfirmed:"Livraison non confirmée",delayed:"Livraison retardée",failed:"Échec de livraison",unverified_payment:"Confirmation du paiement non vérifiée",evidence:"Référence de preuve interne",resolve:"Enregistrer le traitement manuel",confirm:"Confirmez uniquement après vérification indépendante du paiement et remise de la confirmation durable requise par un canal vérifié. Conservez la preuve dans le dossier restreint. Cette action n'envoie pas de courriel et ne modifie aucun abonnement ni paiement.",note:"Traitez les incidents les plus anciens en premier. Le suivi manuel ne modifie pas l'état de livraison du prestataire."},
 de:{title:"Vorfälle bei Vertragsbestätigungen",open:"Vertragswarteschlange öffnen",hide:"Schließen",refresh:"Aktualisieren",more:"Mehr laden",empty:"Keine offenen Vorfälle.",error:"Die Warteschlange ist nicht verfügbar oder wurde geändert. Bitte aktualisieren.",loading:"Wird geladen…",received:"Erfasst (UTC)",reference:"Anbieterreferenz",email:"Ursprünglicher Empfänger",mode:"Umgebung",live:"Produktion",test:"Sandbox",state:"Status",unconfirmed:"Zustellung nicht bestätigt",delayed:"Zustellung verzögert",failed:"Zustellung fehlgeschlagen",unverified_payment:"Zahlungsbestätigung nicht verifiziert",evidence:"Interne Nachweisreferenz",resolve:"Manuelle Bearbeitung erfassen",confirm:"Bestätige erst nach unabhängiger Zahlungsprüfung und Bereitstellung der erforderlichen dauerhaften Vertragsbestätigung über einen geprüften Kanal. Bewahre den Nachweis im geschützten Vorgang auf. Diese Aktion versendet keine E-Mail und ändert weder Abonnements noch Zahlungen.",note:"Bearbeite die ältesten Fälle zuerst. Manuelle Nachverfolgung ändert den Zustellstatus des Anbieters nicht."}
} as const;

export default function ContractReviewPanel({accountId}:{accountId:string}){
 const {language}=useI18n(),c=copy[language];
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const [rows,setRows]=useState<ContractCase[]>([]),[more,setMore]=useState(false);
 const [references,setReferences]=useState<Record<string,string>>({});
 const generation=useRef(0),working=useRef(false),mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++;};},[accountId]);
 function close(){generation.current++;working.current=false;setOpen(false);setRows([]);setMore(false);setBusy(false);setError(false);setReferences({});}
 async function run(append=false,resolve?:ContractCase){
   const client=supabase;if(!client||working.current)return;
   const cursor=append?rows.at(-1):undefined;if(append&&!cursor)return;
   const reference=resolve?references[resolve.kind+":"+resolve.id]??"":"";
   if(resolve&&(!validEvidenceReference(reference)||!window.confirm(c.confirm)))return;
   const version=++generation.current,current=()=>mounted.current&&generation.current===version;
   working.current=true;setOpen(true);setBusy(true);setError(false);
   try{
     let token=await verifiedAccountToken(client.auth,accountId,current);
     if(resolve){
       const {data,error:resolveError}=await accountDataClient(token).rpc("admin_resolve_contract_case",{
         p_actor:accountId,p_kind:resolve.kind,p_id:resolve.id,p_version:resolve.version,p_reference:reference,p_confirmed:true});
       if(resolveError||data!=="updated")throw Error("Contract case changed");
       token=await verifiedAccountToken(client.auth,accountId,current);
     }
     const {data,error:loadError}=await accountDataClient(token).rpc("admin_contract_cases",{p_actor:accountId,
       p_after_at:cursor?.created_at??null,p_after_kind:cursor?.kind??null,p_after_id:cursor?.id??null});
     const page=parseContractCases(data);if(loadError||!page)throw Error("Contract queue unavailable");
     await verifiedAccountToken(client.auth,accountId,current);
     if(current()){
       setRows(previous=>append?[...previous,...page.rows.filter(r=>!previous.some(old=>old.kind===r.kind&&old.id===r.id))]:page.rows);
       setMore(page.more);if(!append)setReferences({});
     }
   }catch{if(current()){setRows([]);setMore(false);setReferences({});setError(true);}}
   finally{if(current()){working.current=false;setBusy(false);}}
 }
 if(!contractReviewEnabled)return null;
 return <section className="withdrawal-review" aria-label={c.title}>
   <h3>{c.title}</h3><p>{c.note}</p>
   <div className="withdrawal-review-actions">
    {!open?<button type="button" className="settings-secondary" onClick={()=>void run()}>{c.open}</button>:<>
      <button type="button" className="settings-secondary" disabled={busy} onClick={()=>void run()}>{c.refresh}</button>
      <button type="button" className="settings-secondary" onClick={close}>{c.hide}</button>
    </>}
   </div>
   {open&&<>
     {busy&&<p role="status">{c.loading}</p>}
     {error&&<p role="alert" className="settings-error">{c.error}</p>}
     {!busy&&!error&&rows.length===0&&<p>{c.empty}</p>}
     {rows.map(row=>{
       const key=row.kind+":"+row.id,value=references[key]??"";
       return <article key={key+":"+row.version} className="withdrawal-review-case">
         <strong>{row.id}</strong>
         <dl><dt>{c.received}</dt><dd>{new Date(row.created_at).toISOString()}</dd><dt>{c.mode}</dt><dd>{row.livemode?c.live:c.test}</dd>
           <dt>{c.reference}</dt><dd>{row.reference}</dd>{row.recipient&&<><dt>{c.email}</dt><dd>{row.recipient}</dd></>}
           <dt>{c.state}</dt><dd>{c[row.state]}</dd></dl>
         <label>{c.evidence}<input type="text" autoComplete="off" maxLength={120} disabled={busy} value={value}
           onChange={event=>setReferences(previous=>({...previous,[key]:event.target.value}))}/></label>
         <button type="button" className="settings-secondary" disabled={busy||!validEvidenceReference(value)} onClick={()=>void run(false,row)}>{c.resolve}</button>
       </article>;
     })}
     {more&&<button type="button" className="settings-secondary" disabled={busy} onClick={()=>void run(true)}>{c.more}</button>}
   </>}
 </section>;
}
