import { useEffect, useRef, useState } from "react";

type WidgetApi={
  render(element:HTMLElement,options:Record<string,unknown>):string;
  remove(id:string):void;
};
type TurnstileWindow=Window&{turnstile?:WidgetApi};
const scriptUrl="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading:Promise<WidgetApi>|null=null;

function loadTurnstile():Promise<WidgetApi>{
  const w=window as TurnstileWindow;
  if(w.turnstile)return Promise.resolve(w.turnstile);
  if(loading)return loading;
  loading=new Promise<WidgetApi>((resolve,reject)=>{
    const script=document.createElement("script");
    script.src=scriptUrl;script.async=true;script.defer=true;
    const finish=(ok:boolean)=>{
      window.clearTimeout(timeout);script.onload=null;script.onerror=null;
      if(ok&&w.turnstile){resolve(w.turnstile);return;}
      script.remove();reject(new Error("Security verification unavailable"));
    };
    const timeout=window.setTimeout(()=>finish(false),12000);
    script.onload=()=>finish(true);script.onerror=()=>finish(false);
    document.head.appendChild(script);
  }).catch(error=>{loading=null;throw error;});
  return loading;
}

const messages={
  en:{pending:"Complete the security check to submit.",error:"The security check could not be completed.",retry:"Reload security check"},
  nl:{pending:"Voltooi de beveiligingscontrole om te verzenden.",error:"De beveiligingscontrole kon niet worden voltooid.",retry:"Beveiligingscontrole opnieuw laden"},
  fr:{pending:"Terminez le contrôle de sécurité pour envoyer.",error:"Le contrôle de sécurité n’a pas pu être terminé.",retry:"Recharger le contrôle de sécurité"},
  de:{pending:"Schließen Sie die Sicherheitsprüfung ab, um abzusenden.",error:"Die Sicherheitsprüfung konnte nicht abgeschlossen werden.",retry:"Sicherheitsprüfung neu laden"},
} as const;

export default function WithdrawalChallenge({siteKey,id,language,onToken}:{siteKey:string;id:string;language:keyof typeof messages;onToken:(token:string|null)=>void}){
  const element=useRef<HTMLDivElement>(null);
  const [failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0),[verified,setVerified]=useState(false);
  const copy=messages[language];
  useEffect(()=>{
    let active=true,api:WidgetApi|undefined,widgetId:string|undefined;
    onToken(null);setFailed(false);setVerified(false);
    const invalidate=(error=false)=>{if(active){onToken(null);setVerified(false);if(error)setFailed(true);}};
    void loadTurnstile().then(loaded=>{
      if(!active||!element.current)return;
      api=loaded;
      widgetId=api.render(element.current,{
        sitekey:siteKey,action:"withdrawal",cData:id,language,size:"flexible",
        callback:(token:string)=>{if(active){onToken(token);setFailed(false);setVerified(true);}},
        "expired-callback":()=>invalidate(true),"timeout-callback":()=>invalidate(true),
        "error-callback":()=>{invalidate(true);return true;}
      });
    }).catch(()=>invalidate(true));
    return ()=>{active=false;if(api&&widgetId!==undefined){try{api.remove(widgetId);}catch{/* unmounted */}}};
  },[siteKey,id,language,onToken,attempt]);
  return <div className="withdrawal-challenge">
    {!verified&&<p role="status">{failed?copy.error:copy.pending}</p>}
    <div ref={element}/>
    {failed&&<button type="button" className="site-button site-button-secondary" onClick={()=>setAttempt(n=>n+1)}>{copy.retry}</button>}
  </div>;
}
