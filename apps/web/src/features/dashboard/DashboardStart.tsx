import { Icon } from "../../components/Icon";
import { useI18n } from "../../lib/i18n";
import { ROUTES, authHref, type Page } from "../../lib/routes";
import { marketingText } from "../marketing/marketing-copy";
import "./DashboardStart.css";

interface Props {
  signedIn:boolean;
  wardrobeReady:boolean;
  colourReady:boolean;
  outfitReady:boolean;
  navigate:(page:Page)=>void;
}
export default function DashboardStart({signedIn,wardrobeReady,colourReady,outfitReady,navigate}:Props){
  const {language}=useI18n();
  const m=(key:Parameters<typeof marketingText>[1])=>marketingText(language,key);
  const steps=[{title:"addClothes",page:"My wardrobe",ready:wardrobeReady},{title:"discoverColours",page:"Color analysis",ready:colourReady},{title:"saveLook",page:"Outfits",ready:outfitReady}] as const;
  if(signedIn&&steps.every(step=>step.ready))return null;
  return <section className="dashboard-start" aria-labelledby="dashboard-start-title">
    <div className="dashboard-start-heading"><div><h2 id="dashboard-start-title">{m("onboarding")}</h2><p>{m("onboardingBody")}</p></div>{signedIn&&<span className="dashboard-start-progress" aria-label={m("complete")}>{steps.filter(step=>step.ready).length}/3</span>}</div>
    <div className="dashboard-start-steps">{steps.map((step,index)=><article key={step.page}><span className="dashboard-start-number" aria-hidden="true">{step.ready?"✓":String(index+1).padStart(2,"0")}</span><div><h3>{m(step.title)}</h3>{step.ready?<span>{m("complete")}</span>:signedIn?<button type="button" onClick={()=>navigate(step.page)}>{m("start")} <Icon name="arrow-up-right"/></button>:<a href={authHref("Sign in",ROUTES[step.page])}>{m("start")} <Icon name="arrow-up-right"/></a>}</div></article>)}</div>
  </section>;
}
