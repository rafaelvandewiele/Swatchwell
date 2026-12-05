// Strict command boundary for the service-only wear-history RPC.
export function parseWearCommand(value){
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
  if(!uuid(value.expectedUserId)||typeof value.action!=="string")return null;
  const expectedUserId=value.expectedUserId.toLowerCase(),action=value.action;
  if(action==="revision")return Object.keys(value).sort().join(",")==="action,expectedUserId"?{action,expectedUserId}:null;
  const shapes={outfit_add:["entryId","itemIds","name","wornOn"],outfit_move:["entryId","wornOn"],outfit_remove:["entryId"],manual_add:["itemIds","wornOn"],garment_remove:["entryId"],garment_reset:[]};
  if(!Object.hasOwn(shapes,action))return null;
  const required=["action","expectedUserId","expectedRevision",...shapes[action]].sort().join(",");
  if(Object.keys(value).sort().join(",")!==required||!Number.isSafeInteger(value.expectedRevision)||value.expectedRevision<0)return null;
  const out={action,expectedUserId,expectedRevision:value.expectedRevision};
  if(shapes[action].includes("entryId")){
    if(!uuid(value.entryId))return null;
    out.entryId=value.entryId.toLowerCase();
  }
  if(shapes[action].includes("wornOn")){
    if(typeof value.wornOn!=="string"||!(/^\d{4}-\d{2}-\d{2}$/.test(value.wornOn)))return null;
    // Round-trip calendar validation without Date constructor quirks for years 0–99.
    const ms=Date.parse(value.wornOn+"T00:00:00Z");
    if(!Number.isFinite(ms)||value.wornOn.startsWith("0000")||new Date(ms).toISOString().slice(0,10)!==value.wornOn)return null;
    out.wornOn=value.wornOn;
  }
  if(shapes[action].includes("itemIds")){
    if(!Array.isArray(value.itemIds)||value.itemIds.length<1||value.itemIds.length>64||(action==="manual_add"&&value.itemIds.length!==1)||
       value.itemIds.some(id=>typeof id!=="string"||id.length<1||id.length>200||!id.trim()||/[\u0000-\u001f\u007f]/.test(id))||
       new Set(value.itemIds).size!==value.itemIds.length)return null;
    out.itemIds=[...value.itemIds];
  }
  if(shapes[action].includes("name")){
    if(value.name!==null&&(typeof value.name!=="string"||value.name.length>2000||/[\u0000-\u001f\u007f]/.test(value.name)))return null;
    out.name=value.name;
  }
  return out;
}

export function wearRpcArgs(command,verifiedActorId){
  if(typeof verifiedActorId!=="string"||verifiedActorId.toLowerCase()!==command.expectedUserId)return null;
  const args={p_actor_id:verifiedActorId,p_expected_user_id:command.expectedUserId};
  if(command.action==="revision")return {name:"wear_history_revision",args};
  return {name:"mutate_wear_history",args:{...args,p_expected_revision:command.expectedRevision,p_action:command.action,
    p_entry_id:command.entryId??null,p_item_ids:command.itemIds??null,p_name:command.name??null,p_worn_on:command.wornOn??null}};
}

export function validateWearResult(command,value){
  if(command.action==="revision")return Number.isSafeInteger(value)&&value>=0?{status:"ok",revision:value}:null;
  if(!value||typeof value!=="object"||!Number.isSafeInteger(value.revision)||value.revision<0)return null;
  if(value.status==="conflict"||value.status==="not_found")return {status:value.status,revision:value.revision};
  if(value.status!=="applied"||value.revision!==command.expectedRevision+1||value.entry_id!==(command.entryId??null)||typeof value.legacy_preserved!=="boolean")return null;
  return {status:"applied",revision:value.revision,entryId:value.entry_id,legacyPreserved:value.legacy_preserved};
}
