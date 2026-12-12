import {useEffect,useRef,useState} from "react";
import {verifiedAccountToken} from "@swatchwell/shared";
import {supabase,accountDataClient} from "../../lib/supabase";
import {useI18n} from "../../lib/i18n";
import {parseReviewPage,type ReviewRow} from "./withdrawal-review-model";
import "./WithdrawalReviewPanel.css";

export const withdrawalReviewEnabled=import.meta.env.VITE_WITHDRAWAL_REVIEW_ENABLED==="true";
const copy={
 en:{title:"Withdrawal requests",open:"Open review queue",hide:"Close review queue",refresh:"Refresh",more:"Load more",empty:"No open requests.",error:"The review queue is unavailable or has changed. Refresh and try again.",loading:"Loading…",received:"Received (UTC)",name:"Consumer",contract:"Contract reference",email:"Acknowledgement email",receipt:"Acknowledgement",pendingReceipt:"Pending",acceptedReceipt:"Accepted by email provider — delivery not confirmed",deliveredReceipt:"Delivered to recipient mail server",delayedReceipt:"Delivery delayed — follow up if unresolved",failedReceipt:"Delivery failed — manual follow-up required",followedUpReceipt:"Delivery failure followed up manually",followup:"Mark delivery followed up",confirmFollowup:"Confirm only after arranging the required durable acknowledgement through a verified route. This records your manual follow-up; it sends no email and changes no contract.",resolved:"Resolved",status:"Review status",pending:"Awaiting review",reviewed:"Reviewed",review:"Mark reviewed",resolve:"Mark resolved",confirm:"Confirm only after independently verifying the contract and eligibility, processing any required cancellation or refund, and sending the required durable response. This action records your confirmation; it does not change billing or send email.",note:"Review the oldest requests first. Acknowledgement acceptance is not proof of delivery. Status changes only record manual review; they never cancel a subscription or issue a refund."},
 nl:{title:"Herroepingsverzoeken",open:"Beheerwachtrij openen",hide:"Beheerwachtrij sluiten",refresh:"Vernieuwen",more:"Meer laden",empty:"Geen openstaande verzoeken.",error:"De wachtrij is niet beschikbaar of is gewijzigd. Vernieuw en probeer opnieuw.",loading:"Laden…",received:"Ontvangen (UTC)",name:"Consument",contract:"Contractreferentie",email:"E-mail voor ontvangstbevestiging",receipt:"Ontvangstbevestiging",pendingReceipt:"In afwachting",acceptedReceipt:"Aanvaard door mailprovider — bezorging niet bevestigd",deliveredReceipt:"Afgeleverd bij ontvangende mailserver",delayedReceipt:"Bezorging vertraagd — opvolgen indien niet opgelost",failedReceipt:"Bezorging mislukt — manuele opvolging vereist",followedUpReceipt:"Mislukte bezorging manueel opgevolgd",followup:"Bezorging als opgevolgd markeren",confirmFollowup:"Bevestig alleen nadat je de vereiste duurzame ontvangstbevestiging via een geverifieerd kanaal hebt geregeld. Dit registreert je manuele opvolging; er wordt geen e-mail verzonden of overeenkomst gewijzigd.",resolved:"Afgehandeld",status:"Behandelstatus",pending:"Te beoordelen",reviewed:"Beoordeeld",review:"Als beoordeeld markeren",resolve:"Als afgehandeld markeren",confirm:"Bevestig alleen nadat je de overeenkomst en het herroepingsrecht onafhankelijk hebt gecontroleerd, een eventuele vereiste stopzetting of terugbetaling hebt verwerkt en het vereiste duurzame antwoord hebt verzonden. Deze actie registreert je bevestiging; ze wijzigt geen betalingen en verstuurt geen e-mail.",note:"Behandel de oudste verzoeken eerst. Aanvaarding door de mailprovider bewijst geen bezorging. Statuswijzigingen registreren alleen manuele behandeling; ze zetten geen abonnement stop en betalen niets terug."},
 fr:{title:"Demandes de rétractation",open:"Ouvrir la file de traitement",hide:"Fermer la file de traitement",refresh:"Actualiser",more:"Charger plus",empty:"Aucune demande ouverte.",error:"La file de traitement est indisponible ou a changé. Actualisez et réessayez.",loading:"Chargement…",received:"Reçu (UTC)",name:"Consommateur",contract:"Référence du contrat",email:"E-mail pour l’accusé de réception",receipt:"Accusé de réception",pendingReceipt:"En attente",acceptedReceipt:"Accepté par le prestataire — livraison non confirmée",deliveredReceipt:"Remis au serveur de messagerie destinataire",delayedReceipt:"Livraison retardée — suivi nécessaire",failedReceipt:"Échec de livraison — suivi manuel nécessaire",followedUpReceipt:"Échec de livraison traité manuellement",followup:"Marquer le suivi comme effectué",confirmFollowup:"Confirmez uniquement après avoir assuré l’accusé durable requis via un canal vérifié. Cette action enregistre le suivi sans envoyer d’e-mail ni modifier le contrat.",resolved:"Traité",status:"État du traitement",pending:"À examiner",reviewed:"Examiné",review:"Marquer comme examiné",resolve:"Marquer comme traité",confirm:"Confirmez uniquement après vérification indépendante du contrat et du droit de rétractation, traitement de toute résiliation ou remboursement requis et envoi de la réponse durable exigée. Cette action enregistre votre confirmation, sans modifier la facturation ni envoyer d’e-mail.",note:"Traitez les demandes les plus anciennes en premier. L’acceptation par le prestataire ne prouve pas la livraison. Ces états enregistrent uniquement le traitement manuel, sans résilier ni rembourser."},
 de:{title:"Widerrufsanträge",open:"Prüfwarteschlange öffnen",hide:"Prüfwarteschlange schließen",refresh:"Aktualisieren",more:"Mehr laden",empty:"Keine offenen Anträge.",error:"Die Warteschlange ist nicht verfügbar oder wurde geändert. Bitte aktualisieren.",loading:"Wird geladen…",received:"Eingegangen (UTC)",name:"Verbraucher",contract:"Vertragsreferenz",email:"E-Mail für die Empfangsbestätigung",receipt:"Empfangsbestätigung",pendingReceipt:"Ausstehend",acceptedReceipt:"Vom Mailanbieter angenommen — Zustellung nicht bestätigt",deliveredReceipt:"An den empfangenden Mailserver zugestellt",delayedReceipt:"Zustellung verzögert — bei Bedarf nachfassen",failedReceipt:"Zustellung fehlgeschlagen — manuelle Nachverfolgung erforderlich",followedUpReceipt:"Zustellfehler manuell bearbeitet",followup:"Zustellfehler als bearbeitet markieren",confirmFollowup:"Bestätige erst nach der erforderlichen dauerhaften Eingangsbestätigung über einen geprüften Kanal. Dies dokumentiert die manuelle Bearbeitung, ohne E-Mail-Versand oder Vertragsänderung.",resolved:"Erledigt",status:"Bearbeitungsstatus",pending:"Zu prüfen",reviewed:"Geprüft",review:"Als geprüft markieren",resolve:"Als erledigt markieren",confirm:"Bestätige erst nach unabhängiger Prüfung des Vertrags und Widerrufsrechts, Bearbeitung erforderlicher Kündigungen oder Rückerstattungen und Versand der erforderlichen dauerhaften Antwort. Diese Aktion dokumentiert deine Bestätigung; sie ändert keine Zahlungen und sendet keine E-Mail.",note:"Bearbeite die ältesten Anträge zuerst. Die Annahme durch den Mailanbieter beweist keine Zustellung. Statusänderungen dokumentieren ausschließlich die manuelle Bearbeitung; sie kündigen oder erstatten nichts."}
} as const;

export default function WithdrawalReviewPanel({accountId}:{accountId:string}){
 const {language}=useI18n(),c=copy[language];
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const [rows,setRows]=useState<ReviewRow[]>([]),[more,setMore]=useState(false);
 const generation=useRef(0),working=useRef(false),mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++;};},[accountId]);
 function close(){
   generation.current++;working.current=false;setOpen(false);setRows([]);setMore(false);setBusy(false);setError(false);
 }
 async function run(append=false,transition?:ReviewRow,followup?:ReviewRow){
   const client=supabase;
   if(!client||working.current)return;
   const cursor=append?rows.at(-1):undefined;
   if(append&&!cursor)return;
   const next=transition?.review_status==="pending"?"reviewed":"resolved";
   if(transition&&(transition.review_status==="resolved"||(next==="resolved"&&!window.confirm(c.confirm))))return;
   if(followup&&(followup.receipt_delivery_status!=="failed"||!followup.receipt_delivery_changed_at||followup.receipt_delivery_followup_at||!window.confirm(c.confirmFollowup)))return;
   const version=++generation.current,current=()=>mounted.current&&generation.current===version;
   working.current=true;setOpen(true);setBusy(true);setError(false);
   try{
     let token=await verifiedAccountToken(client.auth,accountId,current);
     if(transition){
       const {data,error:changeError}=await accountDataClient(token).rpc("admin_withdrawal_transition",{
         p_actor:accountId,p_id:transition.id,p_expected_status:transition.review_status,p_next_status:next,p_resolution_confirmed:next==="resolved"
       });
       if(changeError||data?.status!=="updated"||data?.id!==transition.id||data?.review_status!==next)throw new Error("Review state changed");
       token=await verifiedAccountToken(client.auth,accountId,current);
     }
     if(followup){
       const {data,error:changeError}=await accountDataClient(token).rpc("admin_withdrawal_delivery_followup",{
         p_actor:accountId,p_id:followup.id,p_expected_changed_at:followup.receipt_delivery_changed_at,p_confirmed:true
       });
       if(changeError||data!=="updated")throw new Error("Delivery follow-up state changed");
       token=await verifiedAccountToken(client.auth,accountId,current);
     }
     const {data,error:loadError}=await accountDataClient(token).rpc("admin_withdrawal_delivery_queue",{
       p_actor:accountId,p_after_at:cursor?.submitted_at??null,p_after_id:cursor?.id??null
     });
     if(loadError)throw loadError;
     const page=parseReviewPage(data);
     if(!page)throw new Error("Review queue unavailable");
     await verifiedAccountToken(client.auth,accountId,current);
     if(current()){
       setRows(previous=>append?[...previous,...page.rows.filter(row=>!previous.some(old=>old.id===row.id))]:page.rows);
       setMore(page.more);
     }
   }catch{if(current()){setRows([]);setMore(false);setError(true);}}
   finally{if(current()){working.current=false;setBusy(false);}}
 }
 if(!withdrawalReviewEnabled)return null;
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
     {rows.map(row=><article key={row.id} className="withdrawal-review-case">
       <strong>{row.id}</strong>
       <dl>
         <dt>{c.received}</dt><dd>{new Date(row.submitted_at).toISOString()}</dd>
         <dt>{c.name}</dt><dd>{row.consumer_name}</dd>
         <dt>{c.contract}</dt><dd>{row.contract_reference}</dd>
         <dt>{c.email}</dt><dd>{row.acknowledgement_email}</dd>
         <dt>{c.receipt}</dt><dd>{row.receipt_status!=="accepted"?c.pendingReceipt:row.receipt_delivery_status==="failed"?(row.receipt_delivery_followup_at?c.followedUpReceipt:c.failedReceipt):row.receipt_delivery_status==="delivered"?c.deliveredReceipt:row.receipt_delivery_status==="delayed"?c.delayedReceipt:c.acceptedReceipt}</dd>
         <dt>{c.status}</dt><dd>{row.review_status==="pending"?c.pending:row.review_status==="resolved"?c.resolved:c.reviewed}</dd>
       </dl>
       {row.review_status!=="resolved"&&<button type="button" className="settings-secondary" disabled={busy} onClick={()=>void run(false,row)}>{row.review_status==="pending"?c.review:c.resolve}</button>}
       {row.receipt_delivery_status==="failed"&&!row.receipt_delivery_followup_at&&<button type="button" className="settings-secondary" disabled={busy} onClick={()=>void run(false,undefined,row)}>{c.followup}</button>}
     </article>)}
     {more&&<button type="button" className="settings-secondary" disabled={busy} onClick={()=>void run(true)}>{c.more}</button>}
   </>}
 </section>;
}
