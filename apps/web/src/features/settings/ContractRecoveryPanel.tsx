import {useEffect,useRef,useState} from "react";
import {verifiedAccountToken} from "@swatchwell/shared";
import {supabase,accountDataClient} from "../../lib/supabase";
import {useI18n} from "../../lib/i18n";
import {validEvidenceReference} from "./contract-review-model";
import {parseRecoveryCases,type RecoveryCase} from "./contract-recovery-model";
import "./WithdrawalReviewPanel.css";

export const contractRecoveryEnabled=import.meta.env.VITE_CONTRACT_RECOVERY_ENABLED==="true";
const copy={
 en:{title:"Pre-contract delivery recovery",open:"Open recovery queue",close:"Close",refresh:"Refresh",more:"Load more",empty:"No pending recovery requests.",loading:"Loading…",error:"The request changed or is unavailable. Refresh and retry.",date:"Requested (UTC)",environment:"Environment",live:"Live",test:"Sandbox",reason:"Reason",delivery_repaired:"Delivery needs independent repair",packet_changed:"Contract information changed",old:"Previous recipient and language",next:"Requested recipient and language",digest:"Requested packet SHA-256",evidence:"Internal evidence reference",approve:"Authorize replacement notice",confirm:"Independently verify the repaired recipient or changed contract information and retain the evidence in the restricted operator record. This only authorizes the exact replacement notice; it does not mark delivery, send email, create Checkout or change any payment. The customer must retry and receive a confirmed delivery."},
 nl:{title:"Herstel van precontractuele informatie",open:"Herstelwachtrij openen",close:"Sluiten",refresh:"Vernieuwen",more:"Meer laden",empty:"Geen openstaande herstelverzoeken.",loading:"Laden…",error:"Het verzoek is gewijzigd of niet beschikbaar. Vernieuw en probeer opnieuw.",date:"Aangevraagd (UTC)",environment:"Omgeving",live:"Productie",test:"Sandbox",reason:"Reden",delivery_repaired:"Bezorging moet onafhankelijk worden hersteld",packet_changed:"Contractinformatie gewijzigd",old:"Vorige ontvanger en taal",next:"Aangevraagde ontvanger en taal",digest:"SHA-256 van het aangevraagde contract",evidence:"Interne bewijsreferentie",approve:"Vervangende kennisgeving toestaan",confirm:"Controleer onafhankelijk de herstelde ontvanger of de gewijzigde contractinformatie en bewaar het bewijs in het afgeschermde beheerdossier. Dit staat alleen de exacte vervangende kennisgeving toe. Er wordt geen bezorging gemarkeerd, e-mail verzonden, Checkout gestart of betaling gewijzigd. De klant moet opnieuw proberen en een bevestigde bezorging ontvangen."},
 fr:{title:"Rétablissement des informations précontractuelles",open:"Ouvrir la file de rétablissement",close:"Fermer",refresh:"Actualiser",more:"Charger plus",empty:"Aucune demande en attente.",loading:"Chargement…",error:"La demande a changé ou est indisponible. Actualisez et réessayez.",date:"Demandé (UTC)",environment:"Environnement",live:"Production",test:"Sandbox",reason:"Motif",delivery_repaired:"Livraison à rétablir indépendamment",packet_changed:"Informations contractuelles modifiées",old:"Destinataire et langue précédents",next:"Destinataire et langue demandés",digest:"SHA-256 du document demandé",evidence:"Référence de preuve interne",approve:"Autoriser le document de remplacement",confirm:"Vérifiez indépendamment le destinataire rétabli ou les informations contractuelles modifiées et conservez la preuve dans le dossier restreint. Seul le document de remplacement exact est autorisé. Aucun envoi, aucune validation de livraison, aucun Checkout ni paiement ne sont déclenchés. Le client doit réessayer et recevoir une livraison confirmée."},
 de:{title:"Wiederherstellung vorvertraglicher Informationen",open:"Wiederherstellungswarteschlange öffnen",close:"Schließen",refresh:"Aktualisieren",more:"Mehr laden",empty:"Keine offenen Anfragen.",loading:"Wird geladen…",error:"Die Anfrage wurde geändert oder ist nicht verfügbar. Bitte aktualisieren.",date:"Angefordert (UTC)",environment:"Umgebung",live:"Produktion",test:"Sandbox",reason:"Grund",delivery_repaired:"Zustellung unabhängig wiederherstellen",packet_changed:"Vertragsinformationen geändert",old:"Bisheriger Empfänger und Sprache",next:"Angeforderter Empfänger und Sprache",digest:"SHA-256 der angeforderten Informationen",evidence:"Interne Nachweisreferenz",approve:"Ersatzinformation genehmigen",confirm:"Prüfe den wiederhergestellten Empfänger oder die geänderten Vertragsinformationen unabhängig und bewahre den Nachweis im geschützten Vorgang auf. Nur die exakte Ersatzinformation wird genehmigt. Es wird keine Zustellung bestätigt, keine E-Mail versendet, kein Checkout erstellt und keine Zahlung geändert. Der Kunde muss erneut versuchen und eine bestätigte Zustellung erhalten."}
} as const;
const key=(r:RecoveryCase)=>String(r.livemode)+":"+r.root_attempt;
export default function ContractRecoveryPanel({accountId}:{accountId:string}){
 const {language}=useI18n(),c=copy[language];
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const [rows,setRows]=useState<RecoveryCase[]>([]),[more,setMore]=useState(false),[refs,setRefs]=useState<Record<string,string>>({});
 const mounted=useRef(false),generation=useRef(0),working=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++;};},[accountId]);
 function close(){generation.current++;working.current=false;setOpen(false);setRows([]);setMore(false);setRefs({});setBusy(false);setError(false);}
 async function run(append=false,approve?:RecoveryCase){
   const client=supabase;if(!client||working.current)return;
   const cursor=append?rows.at(-1):undefined;if(append&&!cursor)return;
   const evidence=approve?refs[key(approve)]??"":"";
   if(approve&&(!validEvidenceReference(evidence)||!window.confirm(c.confirm)))return;
   const version=++generation.current,current=()=>mounted.current&&generation.current===version;
   working.current=true;setOpen(true);setBusy(true);setError(false);
   try{
     let token=await verifiedAccountToken(client.auth,accountId,current);
     if(approve){
       const {data,error:approvalError}=await accountDataClient(token).rpc("admin_approve_checkout_recovery_request",{p_actor:accountId,p_root:approve.root_attempt,
         p_livemode:approve.livemode,p_version:approve.version,p_evidence:evidence,p_confirmed:true});
       if(approvalError||data!=="approved")throw Error("Recovery request changed");
       token=await verifiedAccountToken(client.auth,accountId,current);
     }
     const {data,error:loadError}=await accountDataClient(token).rpc("admin_checkout_recovery_requests",{p_actor:accountId,
       p_after_at:cursor?.requested_at??null,p_after_mode:cursor?.livemode??null,p_after_root:cursor?.root_attempt??null});
     const page=parseRecoveryCases(data);if(loadError||!page)throw Error("Recovery queue unavailable");
     await verifiedAccountToken(client.auth,accountId,current);
     if(current()){setRows(previous=>append?[...previous,...page.rows.filter(r=>!previous.some(old=>key(old)===key(r)))]:page.rows);setMore(page.more);if(!append)setRefs({});}
   }catch{if(current()){setRows([]);setMore(false);setRefs({});setError(true);}}
   finally{if(current()){working.current=false;setBusy(false);}}
 }
 if(!contractRecoveryEnabled)return null;
 return <section className="withdrawal-review" aria-label={c.title}>
   <h3>{c.title}</h3>
   <div className="withdrawal-review-actions">
    {!open?<button type="button" className="settings-secondary" onClick={()=>void run()}>{c.open}</button>:<>
      <button type="button" className="settings-secondary" disabled={busy} onClick={()=>void run()}>{c.refresh}</button>
      <button type="button" className="settings-secondary" onClick={close}>{c.close}</button>
    </>}
   </div>
   {open&&<>
     {busy&&<p role="status">{c.loading}</p>}
     {error&&<p role="alert" className="settings-error">{c.error}</p>}
     {!busy&&!error&&rows.length===0&&<p>{c.empty}</p>}
     {rows.map(row=>{
       const k=key(row),value=refs[k]??"";
       return <article key={k+":"+row.version} className="withdrawal-review-case">
         <strong>{row.root_attempt}</strong>
         <dl><dt>{c.date}</dt><dd>{new Date(row.requested_at).toISOString()}</dd><dt>{c.environment}</dt><dd>{row.livemode?c.live:c.test}</dd>
           <dt>{c.reason}</dt><dd>{c[row.reason]}</dd><dt>{c.old}</dt><dd>{row.old_recipient} ({row.old_language.toUpperCase()})</dd>
           <dt>{c.next}</dt><dd>{row.recipient} ({row.language.toUpperCase()})</dd><dt>{c.digest}</dt><dd>{row.packet_sha256}</dd></dl>
         <label>{c.evidence}<input type="text" autoComplete="off" maxLength={120} disabled={busy} value={value}
           onChange={event=>setRefs(previous=>({...previous,[k]:event.target.value}))}/></label>
         <button type="button" className="settings-secondary" disabled={busy||!validEvidenceReference(value)} onClick={()=>void run(false,row)}>{c.approve}</button>
       </article>;
     })}
     {more&&<button type="button" className="settings-secondary" disabled={busy} onClick={()=>void run(true)}>{c.more}</button>}
   </>}
 </section>;
}
