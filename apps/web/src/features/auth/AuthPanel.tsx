import { SwatchSelect } from "../../components/SwatchSelect";
import { Icon } from "../../components/Icon";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabase } from "../../lib/supabase";
import { useI18n, type Language } from "../../lib/i18n";
import { authHref, safeReturnPath } from "../../lib/routes";
import { authCallbackUrl } from "../../lib/site-origins";
import type { AuthCallbackFeedback } from "../../lib/auth-callback";
import { LanguageMenu } from "../../components/LanguageMenu";
import { BrandLink, SiteFooter, WardrobePreview, useMarketingText } from "../marketing/MarketingSite";
import "./AuthPanel.css";

export type AuthMode = "login" | "register" | "forgot" | "update" | "account" | "callback";
interface Props {
  mode: AuthMode;
  accountId: string | null;
  returnPath?: string;
  onLanguage: (language: Language) => void;
  onRecoveryComplete?: () => void;
  onSignOut?: () => void;
  callbackFeedback?: AuthCallbackFeedback;
}
// Resolve the approved current production origin at submission time, not at module load.
const errors: Record<string,string> = {
  invalid_credentials: "Invalid login credentials.",
  email_not_confirmed: "Email not confirmed.",
  user_already_exists: "User already registered.",
  weak_password: "Password is too weak.",
  over_request_rate_limit: "Too many requests. Please try again later.",
  over_email_send_rate_limit: "Too many email requests. Please try again later.",
  same_password: "Please choose a different password.",
};
function authError(error: unknown,t:(key:string)=>string) {
  const code = error && typeof error === "object" && "code" in error && typeof error.code === "string" ? error.code : "";
  return t(errors[code] ?? "Something went wrong.");
}
const titles: Record<Exclude<AuthMode,"callback">,string> = {
  login:"Welcome back",register:"Create your account",forgot:"Reset your password",update:"Choose a new password",account:"Your account",
};

export default function AuthPanel({mode,accountId,returnPath,onLanguage,onRecoveryComplete,onSignOut,callbackFeedback="error"}:Props) {
  const {t,language}=useI18n(),m=useMarketingText();
  const [preferredLanguage,setPreferredLanguage]=useState<Language>(language);
  const [firstName,setFirstName]=useState("");
  const [lastName,setLastName]=useState("");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [account,setAccount]=useState<{email:string;role:string;premium:boolean|null}|null>(null);
  const [accountLoading,setAccountLoading]=useState(mode==="account");
  const inFlight=useRef(false);
  const mounted=useRef(false);
  const next=safeReturnPath(returnPath);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
  useEffect(()=>{
    const client=supabase;
    if(mode!=="account"||!accountId||!client)return;
    let active=true;
    void (async()=>{
      try{
        const {data:auth,error:authErr}=await client.auth.getUser();
        if(authErr||!auth.user||auth.user.id!==accountId||!auth.user.email_confirmed_at)throw new Error("Account unavailable");
        const {data:profile,error:profileError}=await client.from("profiles").select("role,is_premium").eq("id",accountId).maybeSingle();
        if(!active)return;
        setAccount({email:auth.user.email??"",role:profile?.role??"user",premium:profileError||!profile?null:profile.role==="admin"||profile.is_premium===true});
      }catch{if(active)setError("Something went wrong.")}
      finally{if(active)setAccountLoading(false)}
    })();
    return()=>{active=false};
  },[mode,accountId]);

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const client=supabase;
    if(!client||inFlight.current||mode==="account"||mode==="callback")return;
    if(mode==="register"&&(!firstName.trim()||!lastName.trim())){setError(t("Please enter both your first name and surname."));return}
    if(mode==="update"&&!accountId){setError(t("Sign in required."));return}
    inFlight.current=true;setBusy(true);setError("");setMessage("");
    try{
      if(mode==="register"){
        const {error:e}=await client.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:authCallbackUrl(window.location.origin),data:{first_name:firstName.trim(),last_name:lastName.trim(),full_name:firstName.trim()+" "+lastName.trim(),name:firstName.trim()+" "+lastName.trim(),preferred_language:preferredLanguage}}});
        if(e)throw e;
        setPassword("");
        setMessage(t("Registration received. Check your email to verify your account."));
      }else if(mode==="login"){
        const {data,error:e}=await client.auth.signInWithPassword({email:email.trim(),password});
        if(e)throw e;
        if(!data.user.email_confirmed_at){
          await client.auth.signOut({scope:"local"});
          setError(t("Please verify your email address before signing in."));
          return;
        }
        // App redirects only after its verified-email session state changes.
      }else if(mode==="forgot"){
        const {error:e}=await client.auth.resetPasswordForEmail(email.trim(),{redirectTo:authCallbackUrl(window.location.origin,true)});
        if(e)throw e;
        setMessage(t("If an account exists, a password reset link has been sent."));
      }else if(mode==="update"){
        const {data:auth,error:authErr}=await client.auth.getUser();
        if(authErr||!auth.user||auth.user.id!==accountId||!auth.user.email_confirmed_at||!mounted.current)throw new Error("Account changed");
        const {error:e}=await client.auth.updateUser({password});
        if(e)throw e;
        if(mounted.current)onRecoveryComplete?.();
      }
    }catch(err){if(mounted.current)setError(authError(err,t))}
    finally{inFlight.current=false;if(mounted.current)setBusy(false)}
  }
  async function signOut(){
    const client=supabase;
    if(!client||inFlight.current)return;
    inFlight.current=true;setBusy(true);setError("");
    try{
      const {error:e}=await client.auth.signOut({scope:"local"});
      if(e)throw e;
      // A SIGNED_OUT event can remount the account screen before this resolves.
      // Navigation is the intentional result of the user's sign-out action.
      onSignOut?.();
    }catch(err){if(mounted.current)setError(authError(err,t))}
    finally{inFlight.current=false;if(mounted.current)setBusy(false)}
  }
  const callback=mode==="callback";
  const title=callback?m("callbackTitle"):t(titles[mode as Exclude<AuthMode,"callback">]);
  const callbackPending=callbackFeedback==="pending";
  const callbackMessageKey=callbackPending?"callbackPending":callbackFeedback==="confirmed_no_session"?"callbackConfirmedNoSession":callbackFeedback==="recovery_no_session"?"callbackRecoveryNoSession":"callbackError";
  return <div className="site-shell auth-page">
    <header className="auth-page-header site-container"><BrandLink/><div><a href="/">{m("backHome")} <Icon name="arrow-up-right"/></a><LanguageMenu onChange={onLanguage}/></div></header>
    <main className="auth-page-main site-container"><aside className="auth-page-editorial"><span className="site-kicker">{m("eyebrow")}</span><h2>{m("authTitle")}</h2><p>{m("authBody")}</p><WardrobePreview interactive={false}/></aside>
      <section className="auth-panel" aria-labelledby="auth-page-title">
        <span className="auth-eyebrow">{t("SWATCHWELL ACCOUNT")}</span><h1 id="auth-page-title">{title}</h1>
        {mode==="login"&&<p className="auth-account-note">{t("Use the same Swatchwell account you already have. Your wardrobe is stored in your account, not in the website address.")}</p>}
        {callback?<><p className={callbackPending?"auth-message":"auth-error"} role={callbackPending?"status":"alert"}>{m(callbackMessageKey)}</p><div className="auth-links"><a href={authHref("Sign in")}>{t("Sign in")}</a><a href={authHref("Forgot password")}>{t("Forgot password?")}</a></div></>:
          mode==="account"?<div className="auth-account">
            {accountLoading?<p role="status">{m("authCheck")}</p>:account?<><p>{t("Signed in as")} <strong>{account.email}</strong></p><p>{t("Account type:")} {account.role==="admin"?t("Administrator"):t("Personal account")}</p>{account.premium!==null&&<p>{t("Plan:")} {t(account.premium?"Premium":"Free")}</p>}</>:null}
            <a className="auth-primary auth-link-button" href="/settings">{m("accountSettings")}</a>
            <a className="auth-secondary auth-link-button" href="/dashboard">{m("openDashboard")}</a>
            <button type="button" className="auth-secondary" disabled={busy||!supabase} onClick={()=>void signOut()}>{t("Sign out")}</button>
            {error&&<p className="auth-error" role="alert">{t(error)}</p>}
          </div>:<>
            {!supabase&&<p className="auth-message" role="status">{t("Authentication is not configured yet.")}</p>}
            <form onSubmit={submit}>
              {mode==="register"&&<>
                <div className="auth-name-row"><label>{t("First name")}<input type="text" autoComplete="given-name" maxLength={80} required value={firstName} onChange={event=>setFirstName(event.target.value)}/></label>
                <label>{t("Surname")}<input type="text" autoComplete="family-name" maxLength={80} required value={lastName} onChange={event=>setLastName(event.target.value)}/></label></div>
                <label>{t("Preferred language")}<SwatchSelect value={preferredLanguage} onValueChange={event=>setPreferredLanguage(event as Language)}><option value="en">English</option><option value="nl">Nederlands</option><option value="fr">Français</option><option value="de">Deutsch</option></SwatchSelect></label>
              </>}
              {mode!=="update"&&<label>{t("Email address")}<input type="email" autoComplete="email" required value={email} onChange={event=>setEmail(event.target.value)}/></label>}
              {mode!=="forgot"&&<label>{mode==="update"?t("New password"):t("Password")}<input type="password" autoComplete={mode==="login"?"current-password":"new-password"} minLength={mode==="login"?undefined:8} required value={password} onChange={event=>setPassword(event.target.value)}/></label>}
              {error&&<p className="auth-error" role="alert">{error}</p>}
              {message&&<p className="auth-message" role="status">{message}</p>}
              <button type="submit" className="auth-primary" disabled={busy||!supabase||(mode==="update"&&!accountId)}>{busy?t("Please wait…"):t(mode==="register"?"Create account":mode==="forgot"?"Send reset link":mode==="update"?"Update password":"Sign in")}</button>
            </form>
            {mode!=="update"&&<div className="auth-links">
              {mode!=="login"&&<a href={authHref("Sign in",next)}>{t("Sign in")}</a>}
              {mode!=="register"&&<a href={authHref("Create account",next)}>{t("Create account")}</a>}
              {mode!=="forgot"&&<a href={authHref("Forgot password",next)}>{t("Forgot password?")}</a>}
            </div>}
          </>}
      </section>
    </main>
    <SiteFooter onLanguage={onLanguage}/>
  </div>;
}
