export type ReviewRow={id:string;submitted_at:string;language:"en"|"nl"|"fr"|"de";consumer_name:string;contract_reference:string;acknowledgement_email:string;receipt_status:"pending"|"accepted";receipt_delivery_status?:"unconfirmed"|"delayed"|"delivered"|"failed";receipt_delivery_changed_at?:string|null;receipt_delivery_followup_at?:string|null;review_status:"pending"|"reviewed"|"resolved";reviewed_at:string|null};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const validDate=(value:unknown)=>typeof value==="string"&&Number.isFinite(Date.parse(value));
const text=(value:unknown,max:number)=>typeof value==="string"&&value.length>0&&value.length<=max&&!/[\u0000-\u001f\u007f]/.test(value);
export function parseReviewPage(data:unknown):{rows:ReviewRow[];more:boolean}|null{
 if(!Array.isArray(data)||data.length>51)return null;
 const rows:ReviewRow[]=[],seen=new Set<string>();
 for(const v of data){
   if(!v||typeof v!=="object"||typeof v.id!=="string"||!uuid.test(v.id)||seen.has(v.id)||!validDate(v.submitted_at)||
     !["en","nl","fr","de"].includes(v.language)||!text(v.consumer_name,120)||!text(v.contract_reference,200)||!text(v.acknowledgement_email,254)||
     !["pending","accepted"].includes(v.receipt_status)||!["pending","reviewed","resolved"].includes(v.review_status)||
     (v.receipt_delivery_status===undefined?(v.receipt_delivery_changed_at!==undefined||v.receipt_delivery_followup_at!==undefined):
       (!["unconfirmed","delayed","delivered","failed"].includes(v.receipt_delivery_status)||
        (v.receipt_status==="pending"&&v.receipt_delivery_status!=="unconfirmed")||
        (v.receipt_delivery_status==="unconfirmed"?v.receipt_delivery_changed_at!==null:!validDate(v.receipt_delivery_changed_at))||
        (v.receipt_delivery_followup_at!==null&&(v.receipt_delivery_status!=="failed"||!validDate(v.receipt_delivery_followup_at)||
          Date.parse(v.receipt_delivery_followup_at)<Date.parse(v.receipt_delivery_changed_at)))))||
     (v.review_status==="resolved"&&(v.receipt_delivery_status!=="failed"||v.receipt_delivery_followup_at!==null))||
     (v.review_status==="pending"?v.reviewed_at!==null:!validDate(v.reviewed_at)))return null;
   seen.add(v.id);
   // Copy only the exact fields permitted by the review RPC; do not retain
   // any unexpected provider receipt bodies, IDs or other metadata.
   rows.push({id:v.id,submitted_at:v.submitted_at,language:v.language,consumer_name:v.consumer_name,contract_reference:v.contract_reference,
     acknowledgement_email:v.acknowledgement_email,receipt_status:v.receipt_status,...(v.receipt_delivery_status===undefined?{}:{receipt_delivery_status:v.receipt_delivery_status,receipt_delivery_changed_at:v.receipt_delivery_changed_at,receipt_delivery_followup_at:v.receipt_delivery_followup_at}),review_status:v.review_status,reviewed_at:v.reviewed_at});
 }
 return {rows:rows.slice(0,50),more:rows.length===51};
}
