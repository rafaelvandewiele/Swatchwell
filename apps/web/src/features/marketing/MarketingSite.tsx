import { useState, type ReactNode } from "react";
import { Icon } from "../../components/Icon";
import { NavigationDisclosure } from "../../components/NavigationDisclosure";
import { useI18n, type Language } from "../../lib/i18n";
import { ROUTES, authHref, type PublicPage } from "../../lib/routes";
import { PREMIUM_FEATURES, type PremiumFeature } from "../premium/premium-access";
import { marketingText, type MarketingKey } from "./marketing-copy";
import MarketingDemo from "./MarketingDemo";
import { LegalLinks } from "../legal/LegalPage";
import "./MarketingSite.css";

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
export function BrandLink(){
  return <a className="site-brand" href="/" aria-label="Swatchwell"><img src="/logo.png" alt="Swatchwell" width="190" /></a>;
}
export function SiteFooter(){
  const m=useMarketingText();
  return <footer className="site-footer site-container"><div><BrandLink/><p>{m("promise")}</p></div><nav aria-label={m("menu")}>{nav.slice(1).map(([page,key])=><a href={ROUTES[page]} key={page}>{m(key)}</a>)}</nav><nav aria-label={m("legal")}><LegalLinks/></nav><small>© {new Date().getFullYear()} Swatchwell</small></footer>;
}
function LanguageSelect({onChange}:{onChange:(language:Language)=>void}){
  const {language,t}=useI18n();
  return <label className="site-language"><span className="site-sr-only">{t("Preferred language")}</span><select value={language} onChange={event=>onChange(event.target.value as Language)}><option value="en">EN</option><option value="nl">NL</option><option value="fr">FR</option><option value="de">DE</option></select></label>;
}
export function SiteHeader({page,signedIn,onLanguage}:{page?:PublicPage;signedIn:boolean;onLanguage:(language:Language)=>void}){
  const {t}=useI18n(),m=useMarketingText();
  const links = <nav className="site-nav" aria-label={m("menu")}>{nav.map(([target,key])=><a key={target} href={ROUTES[target]} aria-current={page===target?"page":undefined}>{m(key)}</a>)}</nav>;
  const actions = <div className="site-header-actions"><LanguageSelect onChange={onLanguage}/>{signedIn?<a className="site-button" href="/dashboard">{m("dashboard")} <Icon name="arrow-up-right"/></a>:<><a className="site-login" href="/login">{t("Sign in")}</a><a className="site-button" href="/register">{t("Create account")} <Icon name="arrow-up-right"/></a></>}</div>;
  return <header className="site-header"><div className="site-container site-header-inner"><BrandLink/>
    <div className="site-desktop-navigation">{links}{actions}</div>
    <NavigationDisclosure key={page} className="site-mobile-disclosure" label={m("menu")}>{links}{actions}</NavigationDisclosure>
  </div></header>;
}
function StartLink({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <a className="site-button" href={signedIn?"/dashboard":"/register"}>{m(signedIn?"openDashboard":"startFree")} <span aria-hidden="true"><Icon name="arrow-right"/></span></a>;
}
export function WardrobePreview({interactive=true}:{interactive?:boolean}={}){
  const m=useMarketingText();
  return <div className="site-demo-wrap"><MarketingDemo interactive={interactive}/><p className="site-demo-disclaimer">{m("demoDisclaimer")}</p></div>;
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
function Pillars(){
  const m=useMarketingText();
  const steps = [
    ["wardrobe","addClothes","pillarOneBody","/wardrobe"],
    ["palette","discoverColours","pillarTwoBody","/color-analysis"],
    ["outfit","saveLook","pillarThreeBody","/outfits"],
  ] as const;
  return <section className="site-section site-container site-how"><div className="site-section-heading site-section-heading-row"><div><span className="site-kicker">{m("startWith")}</span><h2>{m("howTitle")}</h2></div><p>{m("howBody")}</p></div>
    <div className="site-pillars">{steps.map(([icon,title,body,href],index)=><article key={title}><div className="site-step-top"><span>0{index+1}</span><FeatureIcon kind={icon}/></div><h3>{m(title)}</h3><p>{m(body)}</p><a className="site-text-link" href={href}>{m("openFeature")} <Icon name="arrow-up-right"/></a></article>)}</div>
  </section>;
}
function FeatureCards({premium=false}:{premium?:boolean}){
  const {t}=useI18n(),m=useMarketingText();
  return <div className="site-feature-grid">{(premium?paidFeatures:freeFeatures).map(feature=><article className="site-feature-card" key={feature.page}><div className="site-feature-top"><FeatureIcon kind={feature.icon}/><span className="site-plan-tag">{premium?"Premium":m("freePlan")}</span></div><h3>{t(feature.page)}</h3><p>{m(feature.copy)}</p><a href={ROUTES[feature.page]}>{m("openFeature")} <span aria-hidden="true"><Icon name="arrow-up-right"/></span></a></article>)}</div>;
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
const solutionCases: readonly {id:string;icon:string;title:MarketingKey;body:MarketingKey;tools:readonly SolutionTool[]}[] = [
  {id:"everyday",icon:"outfit",title:"everyday",body:"everydayBody",tools:["Outfits","Outfit history"]},
  {id:"colour",icon:"palette",title:"solutionPalette",body:"solutionPaletteBody",tools:["Color analysis","Colour combinations"]},
  {id:"weekly",icon:"calendar",title:"solutionWeek",body:"solutionWeekBody",tools:["Weekly planner","Outfit history"]},
  {id:"wardrobe",icon:"wardrobe",title:"mindful",body:"mindfulBody",tools:["My wardrobe","Wardrobe insights"]},
  {id:"shopping",icon:"wardrobe",title:"solutionShopping",body:"solutionShoppingBody",tools:["Shopping check","My wardrobe"]},
  {id:"occasion",icon:"outfit",title:"solutionOccasion",body:"solutionOccasionBody",tools:["Style profiles","Outfits"]},
  {id:"travel",icon:"travel",title:"journey",body:"journeyBody",tools:["Travel capsule","Weekly planner"]},
];
function SolutionCards(){
  const m=useMarketingText(),{t}=useI18n();
  return <div className="site-solution-grid">{solutionCases.map((item,index)=><article id={item.id} className="site-solution-card" key={item.id}>
    <div className="site-solution-top"><span className="site-solution-number">0{index+1}</span><FeatureIcon kind={item.icon}/></div>
    <h3>{m(item.title)}</h3><p>{m(item.body)}</p>
    <div className="site-solution-tools"><span className="site-kicker">{m("solutionTools")}</span>{item.tools.map(tool=><a href={ROUTES[tool]} key={tool}><span>{t(tool)}</span><span className="site-plan-tag">{Object.prototype.hasOwnProperty.call(PREMIUM_FEATURES,tool)?"Premium":m("freePlan")}</span><Icon name="arrow-up-right"/></a>)}</div>
  </article>)}</div>;
}
function SolutionExplorer(){
  const m=useMarketingText(),{t}=useI18n();
  const [selectedId,setSelectedId]=useState(solutionCases[0].id);
  const selected=solutionCases.find(item=>item.id===selectedId) ?? solutionCases[0];
  return <div className="site-solution-explorer">
    <div className="site-solution-choices" role="group" aria-label={m("solutionQuestion")}>
      <span className="site-kicker">{m("solutionQuestion")}</span>
      {solutionCases.map((item,index)=><button type="button" key={item.id} aria-pressed={selected.id===item.id} onClick={()=>setSelectedId(item.id)}>
        <span className="site-solution-choice-index">0{index+1}</span><span>{m(item.title)}</span><Icon name="arrow-right"/>
      </button>)}
    </div>
    <div className="site-solution-detail">
      <div className="site-solution-detail-heading"><FeatureIcon kind={selected.icon}/><span className="site-kicker">{m("solutionSelected")}</span></div>
      <h3 aria-live="polite">{m(selected.title)}</h3><p>{m(selected.body)}</p>
      <div className="site-solution-detail-tools">{selected.tools.map(tool=>{
        const feature=freeFeatures.find(item=>item.page===tool) ?? paidFeatures.find(item=>item.page===tool);
        if(!feature)return null;
        return <a key={tool} href={ROUTES[tool]}><div><span className="site-plan-tag">{Object.prototype.hasOwnProperty.call(PREMIUM_FEATURES,tool)?"Premium":m("freePlan")}</span><h4>{t(tool)}</h4><p>{m(feature.copy)}</p></div><Icon name="arrow-up-right"/></a>;
      })}</div>
    </div>
  </div>;
}
function SolutionsSection(){
  const m=useMarketingText();
  return <section className="site-container site-section site-home-solutions"><div className="site-section-heading site-section-heading-row"><div><span className="site-kicker">{m("solutionKicker")}</span><h2>{m("solutionHeadline")}</h2></div><a className="site-text-link" href="/solutions">{m("allSolutions")} <Icon name="arrow-up-right"/></a></div><SolutionExplorer/></section>;
}
function PremiumStory({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <section className="site-container site-section"><div className="site-premium-story"><div><span className="site-kicker">{m("premium")}</span><h2>{m("premiumStory")}</h2><p>{m("premiumStoryBody")}</p><div className="site-premium-actions"><a className="site-button" href="/pricing">{m("pricing")} <Icon name="arrow-right"/></a><StartLink signedIn={signedIn}/></div></div><div className="site-premium-price"><span>{m("premium")}</span><strong>{m("premiumPrice")}</strong><span>{m("month")}</span><p>{m("billing")}</p></div></div></section>;
}
function Home({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <>
    <section className="site-hero site-container site-hero-product">
      <div className="site-hero-copy"><span className="site-kicker">{m("eyebrow")}</span><h1>{m("hero")} <em>{m("heroEm")}</em></h1><p>{m("heroBody")}</p><div className="site-hero-actions"><StartLink signedIn={signedIn}/><a className="site-button site-button-secondary" href="/product">{m("explore")} <Icon name="arrow-up-right"/></a></div><small>{m("promise")}</small>
        <div className="site-hero-benefits">{(["pillarOne","pillarTwo","pillarThree"] as const).map(key=><span key={key}><i aria-hidden="true"/>{m(key)}</span>)}</div>
      </div>
      <WardrobePreview/>
    </section>
    <Pillars/>
    <section className="site-container site-section site-editorial-story"><figure className="site-editorial"><img src="/style-editorial.jpg" width="1200" height="1200" alt="" loading="lazy" decoding="async"/><figcaption><span>SWATCHWELL.</span><span>{m("eyebrow")}</span></figcaption></figure><div><span className="site-kicker">{m("noNewClothes")}</span><h2>{m("pillars")}</h2><p>{m("productBody")}</p><a className="site-button site-button-secondary" href="/product">{m("explore")} <Icon name="arrow-up-right"/></a></div></section>
    <SolutionsSection/><PremiumStory signedIn={signedIn}/><EndCta signedIn={signedIn}/>
  </>;
}
function Product({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <><Intro kicker="product" title="productTitle" body="productBody"/><section id="colour-studio" className="site-container site-section site-product-preview"><WardrobePreview/><div><span className="site-kicker">{m("experience")}</span><h2>{m("demoTitle")}</h2><p>{m("combinations")}</p><StartLink signedIn={signedIn}/></div></section><Pillars/><section className="site-container site-section"><div className="site-section-heading"><span className="site-kicker">{m("freePlan")}</span><h2>{m("core")}</h2></div><FeatureCards/></section><section className="site-container site-section"><div className="site-section-heading"><span className="site-kicker">{m("premium")}</span><h2>{m("premiumStory")}</h2></div><FeatureCards premium/></section><PremiumStory signedIn={signedIn}/><EndCta signedIn={signedIn}/></>;
}
function Solutions({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <><section className="site-container site-intro site-solutions-intro"><span className="site-kicker">{m("solutionKicker")}</span><h1>{m("solutionHeadline")}</h1><p>{m("solutionLead")}</p><div className="site-hero-actions"><StartLink signedIn={signedIn}/><a className="site-button site-button-secondary" href="/product">{m("explore")}</a></div></section>
    <section className="site-container site-section"><SolutionExplorer/></section><section className="site-container site-section site-solutions-directory"><div className="site-section-heading"><span className="site-kicker">{m("solutionKicker")}</span><h2>{m("allSolutions")}</h2></div><nav className="site-solution-nav" aria-label={m("solutions")}>{solutionCases.map(item=><a key={item.id} href={"#"+item.id}>{m(item.title)} <Icon name="arrow-right"/></a>)}</nav><SolutionCards/></section>
    <section className="site-container site-section site-product-preview"><WardrobePreview/><div><span className="site-kicker">{m("experience")}</span><h2>{m("solutionPalette")}</h2><p>{m("solutionPaletteBody")}</p><a className="site-button site-button-secondary" href="/product#colour-studio">{m("explore")} <Icon name="arrow-up-right"/></a></div></section>
    <PremiumStory signedIn={signedIn}/><EndCta signedIn={signedIn}/></>;
}
function Pricing({signedIn}:{signedIn:boolean}){
  const {t}=useI18n(),m=useMarketingText();
  return <><Intro kicker="pricing" title="pricingTitle" body="pricingBody"/><section className="site-container site-section"><span className="site-kicker">{m("individual")}</span><div className="site-pricing-grid">
    <article className="site-price-card"><span className="site-kicker">{m("individual")}</span><h2>{m("freePlan")}</h2><p>{m("freeBody")}</p><div className="site-price"><strong>{m("freePrice")}</strong><span> / {m("month")}</span></div><StartLink signedIn={signedIn}/><ul>{freeFeatures.map(feature=><li key={feature.page}>{t(feature.page)}</li>)}</ul></article>
    <article className="site-price-card site-price-premium"><span className="site-kicker">{m("individual")}</span><h2>Premium</h2><p>{m("premiumBody")}</p><div className="site-price"><strong>{m("premiumPrice")}</strong><span> / {m("month")}</span></div><a className="site-button" href={signedIn?"/settings":authHref("Create account","/settings")}>{m("manage")} <span aria-hidden="true"><Icon name="arrow-right"/></span></a><p className="site-billing-note">{m("billing")}</p><strong className="site-plan-included">{m("included")}</strong><ul>{paidFeatures.map(feature=><li key={feature.page}>{t(feature.page)}</li>)}</ul></article>
  </div><div className="site-team-note"><h3>{m("teams")}</h3><p>{m("teamsBody")}</p></div></section><section className="site-container site-section"><h2 className="site-section-title">{m("comparison")}</h2><div className="site-comparison"><table><thead><tr><th scope="col">{m("product")}</th><th scope="col">{m("freePlan")}</th><th scope="col">Premium</th></tr></thead><tbody>{[...freeFeatures,...paidFeatures].map((feature,index)=><tr key={feature.page}><th scope="row">{t(feature.page)}</th><td>{index<freeFeatures.length?m("includedLabel"):m("notIncluded")}</td><td>{m("includedLabel")}</td></tr>)}</tbody></table></div></section><EndCta signedIn={signedIn}/></>;
}
function Resources({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <><Intro kicker="resources" title="resourcesTitle" body="resourcesBody"/><section className="site-container site-section site-faq">{([["q1","a1"],["q2","a2"],["q3","a3"],["q4","a4"],["q5","a5"],["q6","a6"]] as const).map(([q,a])=><details key={q}><summary>{m(q)}</summary><p>{m(a)}</p></details>)}<div className="site-team-note"><h3>{m("legal")}</h3><div className="site-legal-links"><LegalLinks/></div></div></section><SolutionsSection/><EndCta signedIn={signedIn}/></>;
}
export default function MarketingSite({page,signedIn,onLanguage,children}:{page:PublicPage;signedIn:boolean;onLanguage:(language:Language)=>void;children?:ReactNode}){
  const m=useMarketingText();
  return <div className="site-shell"><a className="site-skip" href="#site-content">{m("skip")}</a><SiteHeader page={page} signedIn={signedIn} onLanguage={onLanguage}/><main id="site-content" className="site-main">
    {page==="Home"?<Home signedIn={signedIn}/>:page==="Product"?<Product signedIn={signedIn}/>:page==="Solutions"?<Solutions signedIn={signedIn}/>:page==="Pricing"?<Pricing signedIn={signedIn}/>:page==="Resources"?<Resources signedIn={signedIn}/>:children}
    </main><SiteFooter/></div>;
}
