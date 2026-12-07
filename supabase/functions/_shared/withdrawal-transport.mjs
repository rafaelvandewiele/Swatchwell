// Public withdrawal transport. No signed-in account token or provider secret
// is needed to submit a consumer declaration. CORS alone is not rate limiting.
const productionOrigins=new Set(["https://swatchwell.app","https://swatchwell.veyca.dev"]);
function loopbackOrigin(value){
  if(typeof value!=="string"||!value)return null;
  try{
    const url=new URL(value);
    return url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname)&&url.origin===value?value:null;
  }catch{return null;}
}
export function withdrawalCorsHeaders(origin,testOrigin=null){
  if(typeof origin!=="string")return null;
  if(origin&&!productionOrigins.has(origin)&&origin!==loopbackOrigin(testOrigin))return null;
  return {...(origin?{"Access-Control-Allow-Origin":origin}:{}),
    "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
}
export async function submitPublicWithdrawal(base,publishableKey,payload,request=fetch){
  const url=new URL(base);
  if((url.protocol!=="https:"&&!loopbackOrigin(url.origin))||url.username||url.password||url.pathname!=="/"||url.search||url.hash||
    typeof publishableKey!=="string"||!publishableKey.trim()||publishableKey.startsWith("sb_secret_"))throw new Error("Withdrawal transport unavailable");
  const response=await request(new URL("/functions/v1/submit-withdrawal",url.origin),{
    method:"POST",headers:{apikey:publishableKey,"Content-Type":"application/json"},
    body:JSON.stringify(payload),credentials:"omit",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(25000),
  });
  if(!response.ok)throw new Error("Withdrawal submission not confirmed");
  return await response.json();
}
