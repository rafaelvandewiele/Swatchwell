// A release is allowed only after known-settled external mutations. An
// uncertain network response leaves the durable lease to expire. A deletion
// lease remains a sticky checkout fence even after successful release.
type Reply={data:unknown;error:unknown};
export type BillingRpc=(name:string,args:Record<string,unknown>)=>PromiseLike<Reply>;
export type BillingKind="checkout"|"deletion";
type Denial="busy"|"deletion_pending"|"missing_account"|"invalid_confirmation"|"unavailable";
export type LeaseResult={ok:false;reason:Denial}|{ok:true;hold:()=>void;settled:()=>void;finish:()=>Promise<boolean>};
const denials=new Set<Denial>(["busy","deletion_pending","missing_account","invalid_confirmation"]);
export async function acquireBillingOperation(rpc:BillingRpc,userId:string,kind:BillingKind,confirmationHash:string|null=null,leaseId=crypto.randomUUID()):Promise<LeaseResult>{
  try{
    const reply=await rpc("claim_billing_operation",{p_user_id:userId,p_kind:kind,p_lease_id:leaseId,p_confirmation_hash:confirmationHash});
    if(reply.error)return {ok:false,reason:"unavailable"};
    if(reply.data!=="acquired")return {ok:false,reason:denials.has(reply.data as Denial)?reply.data as Denial:"unavailable"};
  }catch{return {ok:false,reason:"unavailable"};}
  let uncertain=false,finished=false;
  return {ok:true,
    hold:()=>{uncertain=true;},
    settled:()=>{uncertain=false;},
    finish:async()=>{
      if(finished||uncertain)return false;
      finished=true;
      try{
        const result=await rpc("release_billing_operation",{p_user_id:userId,p_lease_id:leaseId});
        return !result.error&&result.data===true;
      }catch{return false;}
    }
  };
}
