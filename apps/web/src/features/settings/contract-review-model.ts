export type ContractCase={kind:"notice"|"incident";id:string;version:string;created_at:string;livemode:boolean;state:"unconfirmed"|"delayed"|"failed"|"unverified_payment";reference:string;recipient:string|null};
const date=(v:unknown):v is string=>typeof v==="string"&&Number.isFinite(Date.parse(v));
export const validEvidenceReference=(v:string)=>/^[A-Za-z0-9_./:-]{3,120}$/.test(v);
export function parseContractCases(data:unknown):{rows:ContractCase[];more:boolean}|null{
 if(!Array.isArray(data)||data.length>51)return null;
 const rows:ContractCase[]=[],seen=new Set<string>();
 for(const x of data){
   if(!x||typeof x!=="object"||!["notice","incident"].includes(x.kind)||typeof x.id!=="string"||
     typeof x.livemode!=="boolean"||!date(x.version)||!date(x.created_at)||Date.parse(x.version)<Date.parse(x.created_at)||
     typeof x.reference!=="string"||x.reference.length>150||seen.has(x.kind+":"+x.id))return null;
   if(x.kind==="notice"){
     if(!/^[a-f0-9]{64}$/.test(x.id)||!["unconfirmed","delayed","failed"].includes(x.state)||
       !new RegExp("^cs_"+(x.livemode?"live":"test")+"_[A-Za-z0-9_]+$").test(x.reference)||
       typeof x.recipient!=="string"||x.recipient.length>254||!/^[^@\s]+@[^@\s]+$/.test(x.recipient))return null;
   }else if(!new RegExp("^"+String(x.livemode)+":evt_[A-Za-z0-9_]+$").test(x.id)||x.id.length>160||
     x.state!=="unverified_payment"||!/^sub_[A-Za-z0-9_]+$/.test(x.reference)||x.recipient!==null)return null;
   seen.add(x.kind+":"+x.id);
   rows.push({kind:x.kind,id:x.id,version:x.version,created_at:x.created_at,livemode:x.livemode,state:x.state,reference:x.reference,recipient:x.recipient});
 }
 return {rows:rows.slice(0,50),more:rows.length===51};
}
