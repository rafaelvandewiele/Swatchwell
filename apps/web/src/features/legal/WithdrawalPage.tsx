import { useEffect, useRef, useState, type FormEvent } from "react";
import { useI18n } from "../../lib/i18n";
import { supabase, accountDataClient, isSupabaseConfigured } from "../../lib/supabase";
import { verifiedAccountToken } from "@swatchwell/shared";
import { submitPublicWithdrawal } from "../../../../../supabase/functions/_shared/withdrawal-transport.mjs";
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
export default function WithdrawalPage({accountId}:{accountId:string|null}){
  const {language}=useI18n(),c=withdrawalCopy[language];
  const [name,setName]=useState(""),[contract,setContract]=useState(""),[email,setEmail]=useState("");
  const [payload,setPayload]=useState<WithdrawalPayload|null>(null),[receipt,setReceipt]=useState<Receipt|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[accountNotice,setAccountNotice]=useState("");
  const busyRef=useRef(false),mounted=useRef(true),formRef=useRef<HTMLFormElement>(null),heading=useRef<HTMLHeadingElement>(null);
  const accountVersion=useRef(0),submissionVersion=useRef(0),submitStarted=useRef(false);
  const [boundOwner,setBoundOwner]=useState<string|null>(null);
  const ownerChanged=boundOwner!==null&&boundOwner!==accountId;
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;accountVersion.current++;submissionVersion.current++;};},[]);
  useEffect(()=>{if(payload||receipt)heading.current?.focus();},[payload,receipt]);
  useEffect(()=>{
    accountVersion.current++;
    // An account-bound declaration is never shown to a different account,
    // including after a possibly accepted request. Anonymous drafts can
    // survive initial Auth discovery. An already recorded request is not undone.
    if(ownerChanged){
      const mayHaveSubmitted=submitStarted.current;
      submissionVersion.current++;
      submitStarted.current=false;busyRef.current=false;
      setBoundOwner(null);setName("");setContract("");setEmail("");setPayload(null);
      setReceipt(null);setError("");setBusy(false);
      setAccountNotice(mayHaveSubmitted?"after-submit":"account-changed");
    }
  },[accountId,ownerChanged]);
  function bindManualEntry(){
    if(accountId&&!boundOwner)setBoundOwner(accountId);
    accountVersion.current++;
  }
  // Explicit optional prefill, with no login prerequisite and no account data
  // disclosed by the public withdrawal endpoint.
  async function fillAccount(){
    const client=supabase,expected=accountId;
    if(!client||!expected||busyRef.current||payload||ownerChanged)return;
    const generation=++accountVersion.current;
    const current=()=>mounted.current&&generation===accountVersion.current;
    setAccountNotice("");
    try{
      const token=await verifiedAccountToken(client.auth,expected,current);
      const {data:{user},error:authError}=await client.auth.getUser(token);
      if(authError||user?.id!==expected||!user.email||!current())throw new Error();
      const {data:profile,error:profileError}=await accountDataClient(token).from("profiles").select("first_name,last_name").eq("id",expected).maybeSingle();
      if(profileError||!profile)throw new Error();
      await verifiedAccountToken(client.auth,expected,current);
      if(!current())return;
      setBoundOwner(expected);
      setName([profile.first_name,profile.last_name].filter(Boolean).join(" "));
      setContract(user.email);setEmail(user.email);
    }catch{if(current())setAccountNotice("unavailable");}
  }
  function review(event:FormEvent){
    event.preventDefault();
    if(!withdrawalEnabled||!isSupabaseConfigured||ownerChanged)return;
    bindManualEntry();setError("");
    const value=validateWithdrawal({id:crypto.randomUUID(),language,name,contract,email,confirmed:true});
    if(!value){setError(c.invalid);return;}
    setPayload(value);
  }
  async function submit(){
    if(!payload||!isSupabaseConfigured||!withdrawalEnabled||busyRef.current||ownerChanged)return;
    const version=++submissionVersion.current;
    const current=()=>mounted.current&&version===submissionVersion.current;
    submitStarted.current=true;busyRef.current=true;setBusy(true);setError("");
    try{
      const data=await submitPublicWithdrawal(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,payload);
      const verified=verifiedReceipt(data,payload.id);
      if(!verified)throw new Error();
      if(receipt&&receipt.submittedAt!==verified.submittedAt)throw new Error();
      if(current())setReceipt(verified);
    }catch{if(current())setError(c.error);}
    finally{if(current()){busyRef.current=false;setBusy(false);}}
  }
  function saveReceipt(){
    if(!payload||!receipt||ownerChanged)return;
    const blob=new Blob([receiptText(payload,receipt.submittedAt,withdrawalCopy)],{type:"text/plain;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="swatchwell-withdrawal-"+receipt.id+".txt";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const declaration=payload?withdrawalCopy[payload.language]:c;
  const notice=accountNotice==="after-submit"?c.accountChangedAfterSubmit:accountNotice==="account-changed"?c.accountChanged:accountNotice==="unavailable"?c.accountUnavailable:"";
  return <section className="site-container withdrawal-page">
    <span className="site-kicker">SWATCHWELL / PREMIUM</span><h1>{c.title}</h1><p>{c.intro}</p>
    {!withdrawalEnabled||!isSupabaseConfigured?<div className="withdrawal-panel" role="note">{c.draft}</div>:ownerChanged?<div className="withdrawal-panel" role="status">{c.accountChanged}</div>:<>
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
        {accountId&&<button type="button" className="site-button site-button-secondary" onClick={()=>void fillAccount()}>{c.useAccount}</button>}
        {notice&&<p role="status">{notice}</p>}
        <label>{c.name}<input required maxLength={120} autoComplete="name" value={name} onChange={e=>{bindManualEntry();setName(e.target.value)}}/></label>
        <label>{c.contract}<input required maxLength={200} aria-describedby="withdrawal-hint" value={contract} onChange={e=>{bindManualEntry();setContract(e.target.value)}}/></label><small id="withdrawal-hint">{c.hint}</small>
        <label>{c.email}<input required type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>{bindManualEntry();setEmail(e.target.value)}}/></label>
        <p>{c.statement}</p><div className="withdrawal-actions"><button type="submit" className="site-button">{c.review}</button></div>
      </form>}
      {error&&<p role="alert" className="withdrawal-error">{error}</p>}
    </>}
    <a className="site-text-link" href="/privacy">{c.privacy}</a>
  </section>;
}
