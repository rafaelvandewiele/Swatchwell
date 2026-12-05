import { useEffect, useRef, useState, type FormEvent } from "react";
import { useI18n } from "../../lib/i18n";
import { supabase } from "../../lib/supabase";
import { withdrawalCopy, validateWithdrawal, receiptText, type WithdrawalPayload } from "../../../../../supabase/functions/_shared/withdrawal.mjs";
import "./WithdrawalPage.css";

export const withdrawalEnabled=import.meta.env.VITE_WITHDRAWAL_ENABLED==="true";
export function WithdrawalLink({className}:{className?:string}){
  const {language}=useI18n();
  return withdrawalEnabled?<a className={className} href="/withdraw">{withdrawalCopy[language].link}</a>:null;
}
type Receipt={id:string;submittedAt:string;acknowledgement:"accepted"|"pending"};
function verifiedReceipt(value:unknown,expected:string):Receipt|null{
  if(!value||typeof value!=="object")return null;
  const r=value as Record<string,unknown>;
  return r.id===expected&&typeof r.submittedAt==="string"&&Number.isFinite(Date.parse(r.submittedAt))&&
    (r.acknowledgement==="accepted"||r.acknowledgement==="pending")?{id:expected,submittedAt:r.submittedAt,acknowledgement:r.acknowledgement}:null;
}
export default function WithdrawalPage({signedIn}:{signedIn:boolean}){
  const {language}=useI18n(),c=withdrawalCopy[language];
  const [name,setName]=useState(""),[contract,setContract]=useState(""),[email,setEmail]=useState("");
  const [payload,setPayload]=useState<WithdrawalPayload|null>(null),[receipt,setReceipt]=useState<Receipt|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[accountNotice,setAccountNotice]=useState("");
  const busyRef=useRef(false),mounted=useRef(true),formRef=useRef<HTMLFormElement>(null),heading=useRef<HTMLHeadingElement>(null);
  const accountVersion=useRef(0);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;accountVersion.current++;};},[]);
  useEffect(()=>{if(payload||receipt)heading.current?.focus();},[payload,receipt]);
  // Explicit optional prefill, with no login prerequisite and no account data
  // disclosed by the public withdrawal endpoint.
  async function fillAccount(){
    if(!supabase||busyRef.current||payload)return;
    const generation=++accountVersion.current;setAccountNotice("");
    try{
      const {data:{user},error:authError}=await supabase.auth.getUser();
      if(authError||!user?.email_confirmed_at||!user.email)throw new Error();
      const {data:profile,error:profileError}=await supabase.from("profiles").select("first_name,last_name").eq("id",user.id).maybeSingle();
      const {data:latest}=await supabase.auth.getSession();
      if(!mounted.current||generation!==accountVersion.current)return;
      if(profileError||latest.session?.user.id!==user.id)throw new Error();
      setName([profile?.first_name,profile?.last_name].filter(Boolean).join(" "));
      setContract(user.email);setEmail(user.email);
    }catch{if(mounted.current&&generation===accountVersion.current)setAccountNotice(c.accountUnavailable);}
  }
  function review(event:FormEvent){
    event.preventDefault();accountVersion.current++;setError("");
    if(!withdrawalEnabled||!supabase)return;
    const value=validateWithdrawal({id:crypto.randomUUID(),language,name,contract,email,confirmed:true});
    if(!value){setError(c.invalid);return;}
    setPayload(value);
  }
  async function submit(){
    if(!payload||!supabase||!withdrawalEnabled||busyRef.current)return;
    busyRef.current=true;setBusy(true);setError("");
    try{
      const {data,error:invokeError}=await supabase.functions.invoke("submit-withdrawal",{body:payload});
      const verified=verifiedReceipt(data,payload.id);
      if(invokeError||!verified)throw new Error();
      if(receipt&&receipt.submittedAt!==verified.submittedAt)throw new Error();
      if(mounted.current)setReceipt(verified);
    }catch{if(mounted.current)setError(c.error);}
    finally{busyRef.current=false;if(mounted.current)setBusy(false);}
  }
  function saveReceipt(){
    if(!payload||!receipt)return;
    const blob=new Blob([receiptText(payload,receipt.submittedAt,withdrawalCopy)],{type:"text/plain;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="swatchwell-withdrawal-"+receipt.id+".txt";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const declaration=payload?withdrawalCopy[payload.language]:c;
  return <section className="site-container withdrawal-page">
    <span className="site-kicker">SWATCHWELL / PREMIUM</span><h1>{c.title}</h1><p>{c.intro}</p>
    {!withdrawalEnabled||!supabase?<div className="withdrawal-panel" role="note">{c.draft}</div>:<>
      {receipt&&payload?<div className="withdrawal-panel" aria-live="polite">
        <h2 tabIndex={-1} ref={heading}>{declaration.received}</h2><p>{receipt.acknowledgement==="accepted"?declaration.sent:declaration.pending}</p>
        <dl><dt>{declaration.ref}</dt><dd>{receipt.id}</dd><dt>{declaration.time}</dt><dd>{new Date(receipt.submittedAt).toISOString()}</dd></dl>
        <pre className="withdrawal-receipt">{receiptText(payload,receipt.submittedAt,withdrawalCopy)}</pre>
        <div className="withdrawal-actions"><button type="button" className="site-button" onClick={saveReceipt}>{declaration.download}</button>{receipt.acknowledgement==="pending"&&<button type="button" className="site-button site-button-secondary" disabled={busy} onClick={()=>void submit()}>{busy?c.busy:declaration.retry}</button>}</div>
      </div>:payload?<div className="withdrawal-panel">
        <h2 tabIndex={-1} ref={heading}>{declaration.review}</h2><p>{declaration.statement}</p>
        <dl><dt>{declaration.name}</dt><dd>{payload.name}</dd><dt>{declaration.contract}</dt><dd>{payload.contract}</dd><dt>{declaration.email}</dt><dd>{payload.email}</dd></dl>
        <div className="withdrawal-actions"><button type="button" className="site-button" disabled={busy} onClick={()=>void submit()}>{busy?declaration.busy:declaration.confirm}</button><button type="button" className="site-button site-button-secondary" disabled={busy||!!error} onClick={()=>setPayload(null)}>{declaration.back}</button></div>
      </div>:<form className="withdrawal-panel" ref={formRef} onSubmit={review}>
        {signedIn&&<button type="button" className="site-button site-button-secondary" onClick={()=>void fillAccount()}>{c.useAccount}</button>}
        {accountNotice&&<p role="status">{accountNotice}</p>}
        <label>{c.name}<input required maxLength={120} autoComplete="name" value={name} onChange={e=>{accountVersion.current++;setName(e.target.value)}}/></label>
        <label>{c.contract}<input required maxLength={200} aria-describedby="withdrawal-hint" value={contract} onChange={e=>{accountVersion.current++;setContract(e.target.value)}}/></label><small id="withdrawal-hint">{c.hint}</small>
        <label>{c.email}<input required type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>{accountVersion.current++;setEmail(e.target.value)}}/></label>
        <p>{c.statement}</p><div className="withdrawal-actions"><button type="submit" className="site-button">{c.review}</button></div>
      </form>}
      {error&&<p role="alert" className="withdrawal-error">{error}</p>}
    </>}
    <a className="site-text-link" href="/privacy">{c.privacy}</a>
  </section>;
}
