// Trusted server adapter. Inputs must be freshly retrieved from Stripe,
// with the expected notice read from the private database, never from a client.
import {CONTRACT_POLICY_REVISION} from "./contract-packet.mjs";
const hex=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const validId=(x,prefix)=>typeof x==="string"&&x.length<=150&&x.startsWith(prefix)&&/^[A-Za-z0-9_]+$/.test(x);
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const langs=["en","nl","fr","de"];
const money=x=>Number.isSafeInteger(x)&&x>=0&&x<=299;
const timestamp=x=>Number.isSafeInteger(x)&&x>0&&x<4102444800;
const sessionId=(x,live)=>validId(x,live?"cs_live_":"cs_test_");
const sameEmail=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.length<=254&&b.length<=254&&/^[^@\s]+@[^@\s]+$/.test(a)&&/^[^@\s]+@[^@\s]+$/.test(b)&&a.toLowerCase()===b.toLowerCase();
function expectedValid(e){
 return record(e)&&typeof e.livemode==="boolean"&&typeof e.user_id==="string"&&uuid.test(e.user_id)&&validId(e.customer_id,"cus_")&&
   typeof e.attempt==="string"&&hex.test(e.attempt)&&typeof e.packet_sha256==="string"&&hex.test(e.packet_sha256)&&
   e.revision===CONTRACT_POLICY_REVISION&&langs.includes(e.language)&&sameEmail(e.recipient,e.recipient)&&
   typeof e.text==="string"&&e.text.length>0&&new TextEncoder().encode(e.text).length<=100000&&validId(e.priceId,"price_");
}
function sessionMatches(s,e){
 return expectedValid(e)&&record(s)&&s.object==="checkout.session"&&s.livemode===e.livemode&&s.mode==="subscription"&&
   sessionId(s.id,e.livemode)&&s.customer===e.customer_id&&s.client_reference_id===e.user_id&&
   s.metadata?.user_id===e.user_id&&s.metadata?.terms_revision===e.revision&&
   s.metadata?.contract_attempt===e.attempt&&s.metadata?.contract_sha256===e.packet_sha256&&s.metadata?.contract_price===e.priceId&&
   s.consent_collection?.terms_of_service==="required";
}
export function attachContractBinding(form,expected){
 if(!(form instanceof URLSearchParams)||!expectedValid(expected)||expected.delivery!=="delivered")throw Error("contract_information_unverified");
 form.set("metadata[contract_attempt]",expected.attempt);
 form.set("metadata[contract_sha256]",expected.packet_sha256);
 form.set("metadata[contract_price]",expected.priceId);
 form.set("subscription_data[metadata][contract_attempt]",expected.attempt);
 form.set("subscription_data[metadata][contract_sha256]",expected.packet_sha256);
 form.set("subscription_data[metadata][contract_price]",expected.priceId);
}
export function reusableContractCheckout(session,expected){
 return expected?.delivery==="delivered"&&sessionMatches(session,expected)&&session.status==="open"&&
   session.payment_status==="unpaid"&&session.currency==="eur";
}
function verifiedSubscriptionId(invoice){
 // Stripe Basil and newer expose the subscription under parent.
 const modern=invoice.parent?.type==="subscription_details"?invoice.parent.subscription_details?.subscription:null;
 const legacy=invoice.subscription??null;
 if(modern!==null&&modern!==undefined&&legacy!==null&&modern!==legacy)return null;
 const id=modern??legacy;
 return validId(id,"sub_")?id:null;
}
function verifiedLine(invoice,expected,subscription){
 const list=invoice.lines;
 if(list?.object!=="list"||list.has_more!==false||!Array.isArray(list.data)||list.data.length!==1)return false;
 const line=list.data[0],parent=line?.parent,modern=parent?.type==="subscription_item_details"?parent.subscription_item_details:null;
 const legacyPrice=line?.price?.id??null,modernPrice=line?.pricing?.type==="price_details"?line.pricing.price_details?.price:null;
 if(legacyPrice&&modernPrice&&legacyPrice!==modernPrice)return false;
 if(modern&&line.subscription!=null&&line.subscription!==modern.subscription)return false;
 const sub=modern?.subscription??line?.subscription;
 const proration=modern?.proration??line?.proration;
 return record(line)&&line.currency==="eur"&&line.quantity===1&&money(line.amount)&&line.amount===299&&
   (modernPrice??legacyPrice)===expected.priceId&&sub===subscription&&proration===false&&
   timestamp(line.period?.start)&&timestamp(line.period?.end)&&line.period.end>line.period.start;
}
const copy={
 en:["Swatchwell Premium — contract confirmation","Original order confirmation","Initial amount recorded as paid","Standard monthly renewal price","Discount on this order","Tax reported by Checkout","Payment recorded at (UTC)","Checkout reference","Invoice reference","Subscription reference","Terms revision","Exact pre-contract information","Your statutory withdrawal and refund rights remain unaffected."],
 nl:["Swatchwell Premium — contractbevestiging","Bevestiging oorspronkelijke bestelling","Oorspronkelijk als betaald geregistreerd bedrag","Standaard maandelijkse verlengprijs","Korting op deze bestelling","Belasting vermeld door Checkout","Betaling geregistreerd op (UTC)","Checkoutreferentie","Factuurreferentie","Abonnementsreferentie","Versie van de voorwaarden","Exacte precontractuele informatie","Je wettelijke herroepings- en terugbetalingsrechten blijven gelden."],
 fr:["Swatchwell Premium — confirmation du contrat","Confirmation de la commande initiale","Montant initial enregistré comme payé","Prix mensuel standard de renouvellement","Réduction sur cette commande","Taxes indiquées par Checkout","Paiement enregistré le (UTC)","Référence Checkout","Référence de facture","Référence d’abonnement","Version des conditions","Informations précontractuelles exactes","Vos droits légaux de rétractation et de remboursement restent applicables."],
 de:["Swatchwell Premium — Vertragsbestätigung","Bestätigung der ursprünglichen Bestellung","Ursprünglich als bezahlt erfasster Betrag","Regulärer monatlicher Verlängerungspreis","Rabatt auf diese Bestellung","Von Checkout ausgewiesene Steuern","Zahlung erfasst am (UTC)","Checkout-Referenz","Rechnungsreferenz","Abonnementreferenz","Fassung der Bedingungen","Unveränderte vorvertragliche Informationen","Deine gesetzlichen Widerrufs- und Erstattungsrechte bleiben unberührt."]
};
const eur=(cents,lang)=>"EUR "+(cents/100).toFixed(2).replace(".",lang==="en"?".":",");
export async function buildPaidContractNotice(expected,session,invoice){
 if(!sessionMatches(session,expected)||session.status!=="complete"||session.consent?.terms_of_service!=="accepted"||
   !sameEmail(session.customer_details?.email,expected.recipient)||session.currency!=="eur"||
   session.amount_subtotal!==299||!money(session.amount_total)||!money(session.total_details?.amount_discount)||
   !money(session.total_details?.amount_tax)||session.total_details.amount_tax>session.amount_total||session.total_details.amount_shipping!==0||
   session.amount_total!==299-session.total_details.amount_discount||!timestamp(session.created)||
   (session.amount_total>0?session.payment_status!=="paid":session.payment_status!=="no_payment_required"&&session.payment_status!=="paid")||
   !validId(session.invoice,"in_")||!validId(session.subscription,"sub_"))return null;
 const sub=verifiedSubscriptionId(invoice??{});
 if(!record(invoice)||invoice.object!=="invoice"||invoice.id!==session.invoice||invoice.livemode!==expected.livemode||
   invoice.customer!==expected.customer_id||sub!==session.subscription||invoice.status!=="paid"||
   invoice.currency!=="eur"||invoice.billing_reason!=="subscription_create"||invoice.subtotal!==299||
   invoice.total!==session.amount_total||invoice.amount_due!==session.amount_total||invoice.amount_paid!==session.amount_total||
   invoice.amount_remaining!==0||!timestamp(invoice.status_transitions?.paid_at)||
   invoice.status_transitions.paid_at<session.created||!verifiedLine(invoice,expected,sub))return null;
 const bytes=new TextEncoder().encode(expected.text);
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
 if(actual!==expected.packet_sha256)return null;
 const l=expected.language,c=copy[l];
 const text=[c[1],c[2]+": "+eur(session.amount_total,l),c[3]+": "+eur(299,l),
   c[4]+": "+eur(session.total_details.amount_discount,l),c[5]+": "+eur(session.total_details.amount_tax,l),
   c[6]+": "+new Date(invoice.status_transitions.paid_at*1000).toISOString(),
   c[7]+": "+session.id,c[8]+": "+invoice.id,c[9]+": "+sub,c[10]+": "+expected.revision,c[12],"",c[11],"",expected.text].join("\n");
 return {p_attempt:expected.attempt,p_livemode:expected.livemode,p_kind:"confirmation",p_user:expected.user_id,
   p_customer:expected.customer_id,p_session:session.id,p_recipient:expected.recipient,p_language:l,
   p_revision:expected.revision,p_packet_sha256:expected.packet_sha256,p_subject:c[0],p_text:text};
}
