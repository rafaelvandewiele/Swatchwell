// Turnstile verification is mandatory for each attempt to submit a declaration.
// Bind the challenge to the declaration UUID and exact approved hostname;
// a concurrent replay cannot create another declaration with the same token.
export function validWithdrawalChallengeToken(token){
  return typeof token==="string"&&token.length>0&&token.length<=2048&&!/[\u0000-\u0020\u007f]/.test(token);
}
export async function verifyWithdrawalChallenge(secret,token,id,hostname,request=fetch,now=Date.now()){
  if(typeof secret!=="string"||!secret||secret.length>512||!validWithdrawalChallengeToken(token)||
    typeof id!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)||
    typeof hostname!=="string"||!hostname||!Number.isFinite(now))return "invalid";
  try{
    const response=await request("https://challenges.cloudflare.com/turnstile/v0/siteverify",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({secret,response:token}),redirect:"error",signal:AbortSignal.timeout(8000)
    });
    if(!response.ok)return "unavailable";
    const result=await response.json();
    if(!result||typeof result!=="object"||Array.isArray(result))return "unavailable";
    if(result.success!==true){
      if(Array.isArray(result["error-codes"])&&result["error-codes"].some(code=>["internal-error","invalid-input-secret","missing-input-secret","bad-request"].includes(code)))return "unavailable";
      return "invalid";
    }
    const timestamp=typeof result.challenge_ts==="string"?Date.parse(result.challenge_ts):NaN;
    if(result.hostname!==hostname||result.action!=="withdrawal"||result.cdata!==id||!Number.isFinite(timestamp)||timestamp>now+30000||timestamp<now-300000)return "invalid";
    return "verified";
  }catch{return "unavailable";}
}
