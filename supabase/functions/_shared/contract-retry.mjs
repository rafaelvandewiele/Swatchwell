// Called only by the authenticated, ticket-bound receipt worker, after
// withdrawal acknowledgements have had priority. No new public send route.
import {dispatchContractNotice} from "./contract-outbox.mjs";
const id=/^[a-f0-9]{64}$/;
export async function retryContractNotices(admin,resendKey,request=fetch,deadline=Date.now()+25000,clock=Date.now){
 if(typeof resendKey!=="string"||!resendKey||!Number.isFinite(deadline))return {ok:false,attempted:0};
 try{
   const {data,error}=await admin.rpc("list_contract_notice_candidates");
   if(error||!Array.isArray(data)||data.length>10||
     data.some(r=>!r||Object.keys(r).length!==1||typeof r.id!=="string"||!id.test(r.id))||
     new Set(data.map(r=>r.id)).size!==data.length)return {ok:false,attempted:0};
   let attempted=0;
   // At most two provider calls per tick. The request timeout is 12 seconds.
   // Never start one without its full budget remaining. Row claims make
   // webhook/worker contention safe; uncertainty remains pending and monitored.
   for(const row of data){
     if(attempted>=2||clock()+13000>deadline)break;
     await dispatchContractNotice(admin,row.id,resendKey,request);
     attempted++;
   }
   return {ok:true,attempted};
 }catch{return {ok:false,attempted:0};}
}
