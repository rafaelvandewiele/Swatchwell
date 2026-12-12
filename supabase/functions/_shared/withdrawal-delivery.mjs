import {isContractNoticeSubject} from "./contract-notice-subjects.mjs";
// Verify the exact raw bytes using the documented Svix v1 HMAC scheme.
// No request body or secrets are logged. Bound input before parsing.
const maximumBytes=64*1024;
const encoder=new TextEncoder();
const supported=new Set(["email.delivery_delayed","email.delivered","email.bounced","email.failed","email.suppressed","email.complained"]);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function decode64(s){
  if(typeof s!=="string"||!s||s.length>512||!(/^[A-Za-z0-9+/]+={0,2}$/).test(s))return null;
  try{return Uint8Array.from(atob(s),x=>x.charCodeAt(0));}catch{return null;}
}
export function usableSigningSecret(secret){
  const key=typeof secret==="string"&&secret.startsWith("whsec_")?decode64(secret.slice(6)):null;
  return !!key&&key.length>=16&&key.length<=128;
}
async function rawBytes(req){
  if(!req.body)throw Error("missing_body");
  const reader=req.body.getReader(),chunks=[];let size=0;
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      size+=value.byteLength;
      if(size>maximumBytes){await reader.cancel();throw Error("too_large");}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const raw=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length;}
  return raw;
}
export async function verifyWithdrawalDelivery(req,secret,now=Date.now()){
  const id=req.headers.get("svix-id"),stamp=req.headers.get("svix-timestamp"),signatures=req.headers.get("svix-signature");
  if(!usableSigningSecret(secret)||!id||!/^[-_A-Za-z0-9]{1,150}$/.test(id)||
     !stamp||!/^\d{1,12}$/.test(stamp)||!Number.isSafeInteger(Number(stamp))||
     Math.abs(Math.floor(now/1000)-Number(stamp))>300||
     !signatures||signatures.length>2048)return null;
  const length=req.headers.get("content-length");
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maximumBytes))return null;
  try{
    const raw=await rawBytes(req),prefix=encoder.encode(id+"."+stamp+".");
    const signed=new Uint8Array(prefix.length+raw.length);signed.set(prefix);signed.set(raw,prefix.length);
    const key=await crypto.subtle.importKey("raw",decode64(secret.slice(6)),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
    let valid=false;
    for(const entry of signatures.split(/\s+/).slice(0,8)){
      const match=/^v1,([A-Za-z0-9+/]+={0,2})$/.exec(entry);
      const signature=match?decode64(match[1]):null;
      if(signature?.length===32&&await crypto.subtle.verify("HMAC",key,signature,signed))valid=true;
    }
    if(!valid)return null;
    return {payload:JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw))};
  }catch{return null;}
}
export function withdrawalDeliveryArgs(payload){
  if(!payload||typeof payload!=="object"||!supported.has(payload.type))return null;
  const d=payload.data;
  if(!d||typeof d.email_id!=="string"||!uuid.test(d.email_id)||!Array.isArray(d.to)||d.to.length!==1||
    typeof d.to[0]!=="string"||d.to[0].length<3||d.to[0].length>254||
    typeof d.from!=="string"||typeof d.subject!=="string"||d.subject.length<1||d.subject.length>200)return null;
  // Match the exact current sender, whether Resend includes the display name or not.
  const from=d.from.trim().toLowerCase();
  if(from!=="swatchwell@veyca.dev"&&from!=="swatchwell <swatchwell@veyca.dev>")return null;
  return {p_provider_id:d.email_id.toLowerCase(),p_email:d.to[0].trim().toLowerCase(),
    p_sender:"swatchwell@veyca.dev",p_subject:d.subject,p_event:payload.type};
}
const reply=(status)=>new Response(null,{status,headers:{"Cache-Control":"no-store"}});
export function createWithdrawalDeliveryHandler(createAdmin,env,clock=Date.now){
  return async(req)=>{
    if(req.method!=="POST")return reply(405);
    const secret=env("WITHDRAWAL_RESEND_WEBHOOK_SECRET");
    if(!usableSigningSecret(secret))return reply(503);
    const verified=await verifyWithdrawalDelivery(req,secret,clock());
    if(!verified)return reply(401);
    const args=withdrawalDeliveryArgs(verified.payload);
    if(!args)return reply(200);
    try{
      const admin=createAdmin(),{data,error}=await admin.rpc(isContractNoticeSubject(args.p_subject)?"record_contract_delivery":"record_withdrawal_delivery",args);
      return reply(!error&&(data==="recorded"||data==="ignored")?200:503);
    }catch{return reply(503);}
  };
}
