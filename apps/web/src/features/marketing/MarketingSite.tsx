import { useState, type ReactNode } from "react";
import { Icon } from "../../components/Icon";
import { BrandLockup } from "../../components/BrandLockup";
import { NavigationDisclosure } from "../../components/NavigationDisclosure";
import { LanguageMenu } from "../../components/LanguageMenu";
import { useI18n, type Language } from "../../lib/i18n";
import { ROUTES, authHref, type PublicPage } from "../../lib/routes";
import { PREMIUM_FEATURES, type PremiumFeature } from "../premium/premium-access";
import { marketingText, type MarketingKey } from "./marketing-copy";
import MarketingDemo from "./MarketingDemo";
import { featureDetail, solutionDetail, type SolutionDetailKey } from "./marketing-details";
import { LegalLinks } from "../legal/LegalPage";
import {WithdrawalLink} from "../legal/WithdrawalPage";
import "./MarketingSite.css";
import {NEW_SUBSCRIPTIONS_AVAILABLE,newSubscriptionCopy} from "../premium/new-subscription-availability";

const nav = [
  ["Home","home"],["Product","product"],["Solutions","solutions"],["Resources","resources"],["Pricing","pricing"],
] as const;
const freeFeatures = [
  {page:"My wardrobe",icon:"wardrobe",copy:"wardrobe"},
  {page:"Color analysis",icon:"palette",copy:"colours"},
  {page:"Outfits",icon:"outfit",copy:"outfits"},
] as const;
const paidFeatureCopy: Record<PremiumFeature,{icon:string;copy:MarketingKey}> = {
  "Colour combinations":{icon:"palette",copy:"combinations"},
  "Weekly planner":{icon:"calendar",copy:"planner"},
  "Wardrobe insights":{icon:"chart",copy:"insights"},
  "Travel capsule":{icon:"travel",copy:"travel"},
  "Shopping check":{icon:"wardrobe",copy:"shopping"},
  "Style profiles":{icon:"outfit",copy:"profiles"},
  "Outfit history":{icon:"history",copy:"history"},
};
// Pricing and product navigation follow the same list as the Premium gate.
export const paidFeatures = (Object.keys(PREMIUM_FEATURES) as PremiumFeature[]).map(page=>({page,...paidFeatureCopy[page]}));

export function useMarketingText(){
  const {language}=useI18n();
  return (key:MarketingKey)=>marketingText(language,key);
}
export function BrandLink({compactOnMobile=true}:{compactOnMobile?:boolean}={}){
  const {language}=useI18n();
  return <a className="site-brand site-brand--full" href="/"><BrandLockup language={language} compactOnMobile={compactOnMobile}/></a>;
}
export function SiteFooter({onLanguage}:{onLanguage:(language:Language)=>void}){
  const m=useMarketingText();
  return <footer className="site-footer site-container"><div><BrandLink compactOnMobile={false}/><LanguageMenu onChange={onLanguage} placement="up"/></div><nav aria-label={m("menu")}>{nav.slice(1).map(([page,key])=><a href={ROUTES[page]} key={page}>{m(key)}</a>)}</nav><nav aria-label={m("legal")}><LegalLinks/></nav><small>© {new Date().getFullYear()} Swatchwell</small></footer>;
}
export function SiteHeader({page,signedIn,onLanguage}:{page?:PublicPage;signedIn:boolean;onLanguage:(language:Language)=>void}){
  const {t}=useI18n(),m=useMarketingText();
  const links = <nav className="site-nav" aria-label={m("menu")}>{nav.map(([target,key])=><a key={target} href={ROUTES[target]} aria-current={page===target?"page":undefined}>{m(key)}</a>)}</nav>;
  const actions = <div className="site-header-actions"><WithdrawalLink className="site-login"/><LanguageMenu onChange={onLanguage}/>{signedIn?<a className="site-button" href="/dashboard">{m("dashboard")} <Icon name="arrow-up-right"/></a>:<><a className="site-login" href="/login">{t("Sign in")}</a><a className="site-button" href="/register">{t("Create account")} <Icon name="arrow-up-right"/></a></>}</div>;
  return <header className="site-header"><div className="site-container site-header-inner"><BrandLink/>
    <div className="site-desktop-navigation">{links}{actions}</div>
    <NavigationDisclosure key={page} className="site-mobile-disclosure" label={m("menu")}>{links}{actions}</NavigationDisclosure>
  </div></header>;
}
function StartLink({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <a className="site-button" href={signedIn?"/dashboard":"/register"}>{m(signedIn?"openDashboard":"startFree")} <span aria-hidden="true"><Icon name="arrow-right"/></span></a>;
}
export function WardrobePreview({interactive=true,signedIn=false}:{interactive?:boolean;signedIn?:boolean}={}){
  const m=useMarketingText();
  return <div className="site-demo-wrap"><MarketingDemo interactive={interactive} signedIn={signedIn}/><p className="site-demo-disclaimer">{m("demoDisclaimer")}</p></div>;
}
function FeatureIcon({kind}:{kind:string}){
  const paths:Record<string,ReactNode>={
    wardrobe:<><path d="M4 3h16v18H4zM12 3v18M9 10v4M15 10v4"/></>,
    palette:<><circle cx="8" cy="9" r="4"/><circle cx="16" cy="9" r="4"/><circle cx="12" cy="15" r="4"/></>,
    outfit:<><path d="M8 3l4 2 4-2 5 5-4 4-2-2v11H9V10l-2 2-4-4z"/></>,
    calendar:<><rect x="3" y="5" width="18" height="16" rx="1"/><path d="M7 3v4M17 3v4M3 10h18M7 14h2M11 14h2M15 14h2M7 17h2M11 17h2"/></>,
    chart:<><path d="M4 3v17h17M8 16v-4M13 16V8M18 16V4"/></>,
    travel:<><rect x="4" y="7" width="16" height="14" rx="2"/><path d="M9 7V4h6v3M9 10v8M15 10v8"/></>,
    history:<><circle cx="12" cy="12" r="8"/><path d="M12 7v5l4 2M4 5v5h5"/></>,
  };
  return <svg className="site-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[kind]}</svg>;
}
function ProductGuide(){
  const m=useMarketingText(),{t,language}=useI18n();
  const features=[...freeFeatures,...paidFeatures];
  return <section className="site-container site-section site-product-guide" id="product-tools">
    <div className="site-section-heading"><span className="site-kicker">{m("featureIndex")}</span><h2>{m("productCoreTitle")}</h2></div>
    <nav className="site-detail-nav" aria-label={m("featureIndex")}>{features.map(feature=><a href={"#tool-"+feature.icon+"-"+ROUTES[feature.page].slice(1)} key={feature.page}>{t(feature.page)} <Icon name="arrow-right"/></a>)}</nav>
    {features.map((feature,index)=>{
      const [problem,how,why]=featureDetail(language,feature.page);
      const isPaid=index>=freeFeatures.length;
      return <div key={feature.page}>{index===freeFeatures.length&&<div className="site-section-heading site-detail-section-heading"><span className="site-kicker">{m("premium")}</span><h2>{m("productPremiumTitle")}</h2></div>}
        <article className="site-feature-detail" id={"tool-"+feature.icon+"-"+ROUTES[feature.page].slice(1)}>
          <div className="site-feature-detail-intro"><div className="site-feature-detail-meta"><FeatureIcon kind={feature.icon}/><span className="site-plan-tag">{isPaid?"Premium":m("freePlan")}</span><span className="site-detail-number">{String(index+1).padStart(2,"0")}</span></div>
            <h3>{t(feature.page)}</h3><p>{problem}</p><a className="site-text-link" href={ROUTES[feature.page]}>{m("openFeature")} <Icon name="arrow-up-right"/></a>
          </div><div className="site-feature-detail-content"><div><span className="site-kicker">{m("featureHow")}</span><p>{how}</p></div><div><span className="site-kicker">{m("featureWhy")}</span><p>{why}</p></div></div>
        </article></div>;
    })}
  </section>;
}
function EndCta({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <section className="site-container site-end-wrap"><div className="site-end"><span className="site-kicker">SWATCHWELL.</span><h2>{m("ctaTitle")}</h2><p>{m("ctaBody")}</p><StartLink signedIn={signedIn}/></div></section>;
}
function Intro({kicker,title,body}:{kicker:MarketingKey;title:MarketingKey;body:MarketingKey}){
  const m=useMarketingText();
  return <section className="site-container site-intro"><span className="site-kicker">{m(kicker)}</span><h1>{m(title)}</h1><p>{m(body)}</p></section>;
}
type SolutionTool = typeof freeFeatures[number]["page"] | PremiumFeature;
const solutionCases: readonly {id:SolutionDetailKey;icon:string;title:MarketingKey;body:MarketingKey;tools:readonly SolutionTool[]}[] = [
  {id:"everyday",icon:"outfit",title:"everyday",body:"everydayBody",tools:["Outfits","Outfit history"]},
  {id:"colour",icon:"palette",title:"solutionPalette",body:"solutionPaletteBody",tools:["Color analysis","Colour combinations"]},
  {id:"weekly",icon:"calendar",title:"solutionWeek",body:"solutionWeekBody",tools:["Weekly planner","Outfit history"]},
  {id:"wardrobe",icon:"wardrobe",title:"mindful",body:"mindfulBody",tools:["My wardrobe","Wardrobe insights"]},
  {id:"shopping",icon:"wardrobe",title:"solutionShopping",body:"solutionShoppingBody",tools:["Shopping check","My wardrobe"]},
  {id:"occasion",icon:"outfit",title:"solutionOccasion",body:"solutionOccasionBody",tools:["Style profiles","Outfits"]},
  {id:"travel",icon:"travel",title:"journey",body:"journeyBody",tools:["Travel capsule","Weekly planner"]},
];
function SolutionCards(){
  const m=useMarketingText(),{t,language}=useI18n();
  return <div className="site-solution-details">{solutionCases.map((item,index)=>{
    const [problem,example]=solutionDetail(language,item.id);
    return <article id={item.id} className="site-solution-detail-card" key={item.id}>
      <div className="site-solution-situation"><div className="site-solution-top"><span className="site-detail-number">0{index+1}</span><FeatureIcon kind={item.icon}/></div><span className="site-kicker">{m("situation")}</span><h3>{m(item.title)}</h3><p>{problem}</p></div>
      <div className="site-solution-example"><span className="site-kicker">{m("example")}</span><p>{example}</p><span className="site-kicker">{m("outcome")}</span><p>{m(item.body)}</p>
      <div className="site-solution-tools">{item.tools.map(tool=><a href={ROUTES[tool]} key={tool}><span>{t(tool)}</span><span className="site-plan-tag">{Object.prototype.hasOwnProperty.call(PREMIUM_FEATURES,tool)?"Premium":m("freePlan")}</span><Icon name="arrow-up-right"/></a>)}</div></div>
    </article>;
  })}</div>;
}
function SolutionExplorer(){
  const m=useMarketingText(),{language}=useI18n();
  const [selectedId,setSelectedId]=useState(solutionCases[0].id);
  const selected=solutionCases.find(item=>item.id===selectedId) ?? solutionCases[0];
  const [problem]=solutionDetail(language,selected.id);
  return <div className="site-solution-explorer"><div className="site-solution-choices" role="group" aria-label={m("solutionQuestion")}><span className="site-kicker">{m("solutionQuestion")}</span>{solutionCases.map((item,index)=><button type="button" key={item.id} aria-pressed={selected.id===item.id} onClick={()=>setSelectedId(item.id)}><span className="site-solution-choice-index">0{index+1}</span><span>{m(item.title)}</span><Icon name="arrow-right"/></button>)}</div>
    <div className="site-solution-detail"><div className="site-solution-detail-heading"><FeatureIcon kind={selected.icon}/><span className="site-kicker">{m("situation")}</span></div><h3 aria-live="polite">{m(selected.title)}</h3><p>{problem}</p><a className="site-button" href={"#"+selected.id}>{m("example")} <Icon name="arrow-right"/></a></div>
  </div>;
}
function Home({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <>
    <section className="site-hero site-container site-hero-product">
      <div className="site-hero-copy"><span className="site-kicker">{m("eyebrow")}</span><h1>{m("hero")} <em>{m("heroEm")}</em></h1><p>{m("heroBody")}</p><div className="site-hero-actions"><StartLink signedIn={signedIn}/><a className="site-button site-button-secondary" href="/product">{m("explore")} <Icon name="arrow-up-right"/></a></div><small>{m("promise")}</small></div>
      <WardrobePreview signedIn={signedIn}/>
    </section>
    <section className="site-container site-section site-editorial-story site-problem-story"><figure className="site-editorial"><img src="/style-editorial.jpg" width="1200" height="1200" alt="" loading="lazy" decoding="async"/><figcaption><span>SWATCHWELL.</span><span>{m("eyebrow")}</span></figcaption></figure><div><span className="site-kicker">{m("problemKicker")}</span><h2>{m("problemTitle")}</h2><p>{m("problemBody")}</p><a className="site-text-link" href="/solutions">{m("allSolutions")} <Icon name="arrow-up-right"/></a></div></section>
    <section className="site-container site-section site-home-benefit-section"><div className="site-section-heading site-section-heading-row"><div><span className="site-kicker">{m("product")}</span><h2>{m("benefitTitle")}</h2></div><a className="site-text-link" href="/product">{m("explore")} <Icon name="arrow-up-right"/></a></div><div className="site-home-benefit-grid">{([["wardrobe","benefit1","benefit1Body"],["palette","benefit2","benefit2Body"],["calendar","benefit3","benefit3Body"]] as const).map(([icon,title,body])=><article key={title}><FeatureIcon kind={icon}/><h3>{m(title)}</h3><p>{m(body)}</p></article>)}</div></section>
    <section className="site-container site-section"><div className="site-premium-story site-home-plan"><div><span className="site-kicker">{m("premium")}</span><h2>{m("homePlansTitle")}</h2><p>{m("homePlansBody")}</p><div className="site-premium-actions"><a className="site-button" href="/pricing">{m("pricing")} <Icon name="arrow-right"/></a><StartLink signedIn={signedIn}/></div></div><div className={"site-premium-price"+(NEW_SUBSCRIPTIONS_AVAILABLE?"":" site-price-unavailable")}><span>{m("premium")}</span><strong>{m("premiumPrice")}</strong>{NEW_SUBSCRIPTIONS_AVAILABLE&&<span>{m("month")}</span>}<p>{m("billing")}</p></div></div></section>
    <EndCta signedIn={signedIn}/>
  </>;
}
function Product({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <><Intro kicker="product" title="productTitle" body="productBody"/><ProductGuide/>
    <section id="colour-studio" className="site-container site-section site-product-preview"><WardrobePreview signedIn={signedIn}/><div><span className="site-kicker">{m("experience")}</span><h2>{m("demoTitle")}</h2><p>{m("combinations")}</p><a className="site-button site-button-secondary" href="/pricing">{m("pricing")} <Icon name="arrow-right"/></a></div></section><EndCta signedIn={signedIn}/></>;
}
function Solutions({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <><section className="site-container site-intro site-solutions-intro"><span className="site-kicker">{m("solutionKicker")}</span><h1>{m("solutionHeadline")}</h1><p>{m("solutionLead")}</p></section>
    <section className="site-container site-section"><SolutionExplorer/></section>
    <section className="site-container site-section site-solutions-directory"><div className="site-section-heading"><span className="site-kicker">{m("solutionKicker")}</span><h2>{m("allSolutions")}</h2></div><SolutionCards/></section>
    <EndCta signedIn={signedIn}/></>;
}
function Pricing({signedIn}:{signedIn:boolean}){
  const {t}=useI18n(),m=useMarketingText();
  return <><Intro kicker="pricing" title="pricingTitle" body="pricingBody"/><section className="site-container site-section"><span className="site-kicker">{m("individual")}</span><div className="site-pricing-grid">
    <article className="site-price-card"><span className="site-kicker">{m("individual")}</span><h2>{m("freePlan")}</h2><p>{m("freeBody")}</p><div className="site-price"><strong>{m("freePrice")}</strong><span> / {m("month")}</span></div><StartLink signedIn={signedIn}/><ul>{freeFeatures.map(feature=><li key={feature.page}>{t(feature.page)}</li>)}</ul></article>
    <article className="site-price-card site-price-premium"><span className="site-kicker">{m("individual")}</span><h2>Premium</h2><p>{m("premiumBody")}</p><div className={"site-price"+(NEW_SUBSCRIPTIONS_AVAILABLE?"":" site-price-unavailable")}><strong>{m("premiumPrice")}</strong>{NEW_SUBSCRIPTIONS_AVAILABLE&&<span> / {m("month")}</span>}</div><a className="site-button" href={signedIn?"/settings":authHref(NEW_SUBSCRIPTIONS_AVAILABLE?"Create account":"Sign in","/settings")}>{m("manage")} <span aria-hidden="true"><Icon name="arrow-right"/></span></a><p className="site-billing-note">{m("billing")}</p><strong className="site-plan-included">{m("included")}</strong><ul>{paidFeatures.map(feature=><li key={feature.page}>{t(feature.page)}</li>)}</ul></article>
  </div></section><section className="site-container site-section"><h2 className="site-section-title">{m("comparison")}</h2><div className="site-comparison"><table><thead><tr><th scope="col">{m("product")}</th><th scope="col">{m("freePlan")}</th><th scope="col">Premium</th></tr></thead><tbody>{[...freeFeatures,...paidFeatures].map((feature,index)=><tr key={feature.page}><th scope="row">{t(feature.page)}</th><td>{index<freeFeatures.length?m("includedLabel"):m("notIncluded")}</td><td>{m("includedLabel")}</td></tr>)}</tbody></table></div></section><section className="site-container site-section"><div className="site-section-heading"><h2>{m("planChoiceTitle")}</h2></div><div className="site-plan-fit"><article><span className="site-kicker">{m("freePlan")}</span><p>{m("freeFit")}</p><StartLink signedIn={signedIn}/></article><article><span className="site-kicker">{m("premium")}</span><p>{m("premiumFit")}</p><a className="site-button site-button-secondary" href={signedIn?"/settings":authHref(NEW_SUBSCRIPTIONS_AVAILABLE?"Create account":"Sign in","/settings")}>{m("manage")} <Icon name="arrow-right"/></a></article></div></section><section className="site-container site-section site-billing-info"><h2 className="site-section-title">{m("billingTitle")}</h2><p>{m("billingBody")}</p><a className="site-text-link" href="/subscription-policy">{m("legal")} <Icon name="arrow-up-right"/></a><FaqGroup title="faqAccount" items={[["q6","a6"],["q9","a9"]]}/><div className="site-team-note"><h3>{m("teams")}</h3><p>{m("teamsBody")}</p></div></section><EndCta signedIn={signedIn}/></>;
}
function FaqGroup({title,items}:{title:MarketingKey;items:readonly (readonly [MarketingKey,MarketingKey])[]}){
  const m=useMarketingText();
  return <div className="site-faq-group"><h3>{m(title)}</h3>{items.map(([q,a])=><details key={q}><summary>{m(q)}<Icon name="arrow-right"/></summary><p>{m(a)}</p></details>)}</div>;
}
function Resources({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <><Intro kicker="resources" title="resourcesTitle" body="resourcesBody"/>
    <section className="site-container site-section site-start-guide"><div className="site-section-heading"><h2>{m("guideTitle")}</h2><p>{m("guideBody")}</p></div><div className="site-guide-grid">{([["addClothes","guide1","/wardrobe"],["discoverColours","guide2","/color-analysis"],["saveLook","guide3","/outfits"]] as const).map(([title,body,href],index)=><article key={title}><span className="site-detail-number">0{index+1}</span><h3>{m(title)}</h3><p>{m(body)}</p><a className="site-text-link" href={href}>{m("openFeature")} <Icon name="arrow-up-right"/></a></article>)}</div></section>
    <section className="site-container site-section site-faq"><div className="site-section-heading"><h2>{m("faqTitle")}</h2></div><div className="site-faq-layout">
      <FaqGroup title="faqWardrobe" items={[["q1","a1"],["q2","a2"],["q7","a7"]]}/>
      <FaqGroup title="faqColours" items={[["q3","a3"],["q8","a8"],["q10","a10"]]}/>
      <FaqGroup title="faqAccount" items={[["q4","a4"],["q5","a5"],["q6","a6"],["q9","a9"],["q11","a11"]]}/>
    </div></section>
    <section className="site-container site-section"><div className="site-section-heading"><h2>{m("supportNext")}</h2></div><div className="site-support-links">{([["product","supportProduct","/product"],["pricing","supportPricing","/pricing"],["accountSettings","supportSettings",signedIn?"/settings":authHref("Create account","/settings")]] as const).map(([title,body,href])=><a href={href} key={title}><strong>{m(title)}</strong><span>{m(body)}</span><Icon name="arrow-up-right"/></a>)}</div></section>
    <section className="site-container site-section site-resources-legal"><h2 className="site-section-title">{m("legal")}</h2><div className="site-legal-links"><LegalLinks/></div></section>
  </>;
}
export default function MarketingSite({page,signedIn,onLanguage,children}:{page:PublicPage;signedIn:boolean;onLanguage:(language:Language)=>void;children?:ReactNode}){
  const m=useMarketingText(),{language}=useI18n();
  const availability=newSubscriptionCopy[language];
  return <div className="site-shell"><a className="site-skip" href="#site-content">{m("skip")}</a><SiteHeader page={page} signedIn={signedIn} onLanguage={onLanguage}/><main id="site-content" className="site-main">
    {!NEW_SUBSCRIPTIONS_AVAILABLE&&<section className="site-container site-subscription-status" aria-label={availability.short}><p role="status">{availability.paused} {availability.existing}</p></section>}
    {page==="Home"?<Home signedIn={signedIn}/>:page==="Product"?<Product signedIn={signedIn}/>:page==="Solutions"?<Solutions signedIn={signedIn}/>:page==="Pricing"?<Pricing signedIn={signedIn}/>:page==="Resources"?<Resources signedIn={signedIn}/>:children}
    </main><SiteFooter onLanguage={onLanguage}/></div>;
}
