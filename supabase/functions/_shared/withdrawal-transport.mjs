import { validWithdrawalChallengeToken } from "./withdrawal-challenge.mjs";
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
    "Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
}
function publicKey(value){
  if(typeof value!=="string")return false;
  if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(value))return true;
  // Legacy public anon JWTs remain supported, but a service-role or user
  // token must never be attached to this anonymous request.
  if(!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value))return false;
  try{return JSON.parse(atob(value.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")))?.role==="anon";}catch{return false;}
}
function endpoint(base,publishableKey){
  const url=new URL(base);
  const hosted=url.protocol==="https:"&&url.port===""&&/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname);
  if((!hosted&&!loopbackOrigin(url.origin))||url.username||url.password||url.pathname!=="/"||url.search||url.hash||!publicKey(publishableKey))throw new Error("Withdrawal transport unavailable");
  return new URL("/functions/v1/submit-withdrawal",url.origin);
}
export async function fetchWithdrawalAvailability(base,publishableKey,request=fetch){
  try{
    const response=await request(endpoint(base,publishableKey),{method:"GET",headers:{apikey:publishableKey},credentials:"omit",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
    if(!response.ok)return false;
    return (await response.json())?.available===true;
  }catch{return false;}
}
export async function submitPublicWithdrawal(base,publishableKey,payload,challenge,request=fetch){
  if(!validWithdrawalChallengeToken(challenge))throw new Error("Withdrawal verification required");
  const response=await request(endpoint(base,publishableKey),{
    method:"POST",headers:{apikey:publishableKey,"Content-Type":"application/json"},
    body:JSON.stringify({declaration:payload,challenge}),credentials:"omit",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(25000),
  });
  if(!response.ok)throw new Error("Withdrawal submission not confirmed");
  return await response.json();
}
