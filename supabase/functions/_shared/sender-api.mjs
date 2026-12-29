const endpoint="https://api.sender.net/v2/message/send";
const emailPattern=/^[^@\s]+@[^@\s]+$/;
const idPattern=/^[A-Za-z0-9._-]{8,150}$/;
export const senderFrom=Object.freeze({email:"no-reply@swatchwell.app",name:"Swatchwell"});
export function createSenderBody({to,subject,text,html}){
  const body={from:senderFrom,to:{email:to},subject};
  if(text!==undefined)body.text=text;
  if(html!==undefined)body.html=html;
  const serialized=JSON.stringify(body);
  if(!validSenderBody(serialized,to))throw Error("sender_message_invalid");
  return serialized;
}
export function validSenderBody(serialized,recipient){
  if(typeof serialized!=="string"||new TextEncoder().encode(serialized).length>150000)return false;
  try{
    const body=JSON.parse(serialized);
    if(!body||typeof body!=="object"||Array.isArray(body))return false;
    const keys=Object.keys(body).sort().join(",");
    if(!["from,subject,text,to","from,html,subject,to","from,html,subject,text,to"].includes(keys))return false;
    if(!body.from||Object.keys(body.from).sort().join(",")!=="email,name"||
       body.from.email!==senderFrom.email||body.from.name!==senderFrom.name)return false;
    if(!body.to||Object.keys(body.to).sort().join(",")!=="email"||
       typeof body.to.email!=="string"||!emailPattern.test(body.to.email)||
       (recipient!==undefined&&body.to.email!==recipient))return false;
    if(typeof body.subject!=="string"||body.subject.length<1||body.subject.length>200||/[\u0000-\u001f\u007f]/.test(body.subject))return false;
    if(body.text!==undefined&&(typeof body.text!=="string"||body.text.length<1||new TextEncoder().encode(body.text).length>120000))return false;
    if(body.html!==undefined&&(typeof body.html!=="string"||body.html.length<1||new TextEncoder().encode(body.html).length>140000))return false;
    return body.text!==undefined||body.html!==undefined;
  }catch{return false;}
}
export async function dispatchSenderEmail(senderKey,body,idempotencyKey,request=fetch){
  if(typeof senderKey!=="string"||senderKey.trim().length<16||/[\s]/.test(senderKey)||
     typeof idempotencyKey!=="string"||idempotencyKey.length<1||idempotencyKey.length>255||
     !validSenderBody(body))return null;
  try{
    const response=await request(endpoint,{method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
      headers:{Authorization:"Bearer "+senderKey,"Content-Type":"application/json","Accept":"application/json","Idempotency-Key":idempotencyKey},body});
    if(!response.ok)return null;
    const result=await response.json();
    return result?.success===true&&typeof result.emailId==="string"&&idPattern.test(result.emailId)?result.emailId:null;
  }catch{return null;}
}
