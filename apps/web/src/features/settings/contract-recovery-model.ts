export type RecoveryReason="delivery_repaired"|"packet_changed";
export type RecoveryLanguage="en"|"nl"|"fr"|"de";
export type RecoveryCase={livemode:boolean;root_attempt:string;version:string;requested_at:string;reason:RecoveryReason;
 old_recipient:string;old_language:RecoveryLanguage;old_delivery:"unconfirmed"|"delayed"|"delivered"|"failed";
 recipient:string;language:RecoveryLanguage;packet_sha256:string};
const hex=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const language=(x:unknown):x is RecoveryLanguage=>typeof x==="string"&&["en","nl","fr","de"].includes(x);
const email=(x:unknown):x is string=>typeof x==="string"&&x.length<=254&&/^[^@\s]+@[^@\s]+$/.test(x);
export function parseRecoveryCases(value:unknown):{rows:RecoveryCase[];more:boolean}|null{
 if(!Array.isArray(value)||value.length>51)return null;
 const rows:RecoveryCase[]=[],seen=new Set<string>();
 for(const x of value){
   if(!x||typeof x!=="object"||typeof x.livemode!=="boolean"||typeof x.root_attempt!=="string"||!hex.test(x.root_attempt)||
     typeof x.version!=="string"||!uuid.test(x.version)||typeof x.requested_at!=="string"||!Number.isFinite(Date.parse(x.requested_at))||
     !["delivery_repaired","packet_changed"].includes(x.reason)||!email(x.old_recipient)||!email(x.recipient)||
     !language(x.old_language)||!language(x.language)||!["unconfirmed","delayed","delivered","failed"].includes(x.old_delivery)||
     typeof x.packet_sha256!=="string"||!hex.test(x.packet_sha256)||seen.has(x.livemode+":"+x.root_attempt))return null;
   seen.add(x.livemode+":"+x.root_attempt);
   rows.push({livemode:x.livemode,root_attempt:x.root_attempt,version:x.version,requested_at:x.requested_at,reason:x.reason,
     old_recipient:x.old_recipient,old_language:x.old_language,old_delivery:x.old_delivery,recipient:x.recipient,language:x.language,packet_sha256:x.packet_sha256});
 }
 return {rows:rows.slice(0,50),more:rows.length===51};
}
