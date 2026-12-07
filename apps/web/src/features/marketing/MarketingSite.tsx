import type { ReactNode } from "react";
import { Icon } from "../../components/Icon";
import { NavigationDisclosure } from "../../components/NavigationDisclosure";
import { useI18n, type Language } from "../../lib/i18n";
import { ROUTES, authHref, type PublicPage } from "../../lib/routes";
import { PREMIUM_FEATURES, type PremiumFeature } from "../premium/premium-access";
import { marketingText, type MarketingKey } from "./marketing-copy";
import { LegalLinks } from "../legal/LegalPage";
import { WithdrawalLink } from "../legal/WithdrawalPage";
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
  const actions = <div className="site-header-actions"><WithdrawalLink className="site-login"/><LanguageSelect onChange={onLanguage}/>{signedIn?<a className="site-button" href="/dashboard">{m("dashboard")} <Icon name="arrow-up-right"/></a>:<><a className="site-login" href="/login">{t("Sign in")}</a><a className="site-button" href="/register">{t("Create account")} <Icon name="arrow-up-right"/></a></>}</div>;
  return <header className="site-header"><div className="site-container site-header-inner"><BrandLink/>
    <div className="site-desktop-navigation">{links}{actions}</div>
    <NavigationDisclosure key={page} className="site-mobile-disclosure" label={m("menu")}>{links}{actions}</NavigationDisclosure>
  </div></header>;
}
function StartLink({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <a className="site-button" href={signedIn?"/dashboard":"/register"}>{m(signedIn?"openDashboard":"startFree")} <span aria-hidden="true"><Icon name="arrow-right"/></span></a>;
}
function GarmentArt({kind,colour}:{kind:"jacket"|"shirt"|"trousers";colour:string}){
  // Original, illustrative silhouettes (not images of a user's clothing).
  return <svg viewBox="0 0 140 156" fill="none" aria-hidden="true">
    {kind==="trousers"?<><path d="M37 9H103L110 149H77L70 63L63 149H30L37 9Z" fill={colour} stroke="#635c51" strokeWidth="1.3"/><path d="M37 20H103M70 20V55M47 24L41 40M93 24L99 40M54 63L48 144M86 63L92 144" stroke="#635c51" opacity=".48"/></>:kind==="shirt"?<><path d="M49 10L63 18H77L91 10L118 23L137 60L113 72L103 51V146H37V51L27 72L3 60L22 23Z" fill={colour} stroke="#a49a87" strokeWidth="1.3"/><path d="M49 10L40 28L60 42L70 18L80 42L100 28L91 10M70 42V146M81 57H96V80H81Z" stroke="#a49a87" strokeWidth="1.1"/>{[53,70,87,104,121,138].map(y=><circle key={y} cx="70" cy={y} r="1.7" fill="#a49a87"/>)}</>:<><path d="M49 10L62 18H78L91 10L118 25L135 130L111 135L101 71V147H39V71L29 135L5 130L22 25Z" fill={colour} stroke="#182332" strokeWidth="1.3"/><path d="M49 10L42 34L54 44L47 55L70 102L93 55L86 44L98 34L91 10M70 102V147M45 106H59M81 106H95" stroke="#7f8a95" strokeWidth="1.25"/><circle cx="73" cy="111" r="2" fill="#bba78b"/><circle cx="73" cy="128" r="2" fill="#bba78b"/></>}
  </svg>;
}
export function WardrobePreview(){
  const m=useMarketingText();
  const pieces=[{kind:"jacket",colour:"#28394d",label:"previewUpper"},{kind:"shirt",colour:"#f6f0df",label:"previewShirt"},{kind:"trousers",colour:"#bbab8d",label:"previewBottom"}] as const;
  return <figure className="site-preview"><div className="site-preview-top"><div className="site-preview-dots" aria-hidden="true"><i/><i/><i/></div><span>SWATCHWELL.</span><span className="site-preview-tag">{m("preview")}</span></div>
    <div className="site-preview-content"><div className="site-preview-eyebrow">{m("previewPalette")}</div><h2>{m("previewTitle")}</h2><div className="site-preview-pieces">{pieces.map(piece=><div key={piece.kind}><div className="site-preview-garment"><GarmentArt kind={piece.kind} colour={piece.colour}/></div><small>{m(piece.label)}</small></div>)}</div>
    <div className="site-preview-palette" aria-hidden="true">{pieces.map(piece=><span key={piece.kind} style={{backgroundColor:piece.colour}}/>)}<span style={{backgroundColor:"#7d7e6a"}}/><span style={{backgroundColor:"#755843"}}/></div></div>
  </figure>;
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
function FeatureCards({premium=false}:{premium?:boolean}){
  const {t}=useI18n(),m=useMarketingText();
  return <div className="site-feature-grid">{(premium?paidFeatures:freeFeatures).map(feature=><article className="site-feature-card" key={feature.page}><FeatureIcon kind={feature.icon}/><h3>{t(feature.page)}</h3><p>{m(feature.copy)}</p><a href={ROUTES[feature.page]}>{m("openFeature")} <span aria-hidden="true"><Icon name="arrow-up-right"/></span></a></article>)}</div>;
}
function EndCta({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <section className="site-container site-end-wrap"><div className="site-end"><span className="site-kicker">SWATCHWELL.</span><h2>{m("ctaTitle")}</h2><p>{m("ctaBody")}</p><StartLink signedIn={signedIn}/></div></section>;
}
function Intro({kicker,title,body}:{kicker:MarketingKey;title:MarketingKey;body:MarketingKey}){
  const m=useMarketingText();
  return <section className="site-container site-intro"><span className="site-kicker">{m(kicker)}</span><h1>{m(title)}</h1><p>{m(body)}</p></section>;
}
function Home({signedIn}:{signedIn:boolean}){
  const m=useMarketingText(),{t}=useI18n();
  const steps=[["01","wardrobe","pillarOne","homeStep1"],["02","palette","pillarTwo","homeStep2"],["03","outfit","pillarThree","homeStep3"]] as const;
  const uses=[["outfit","homeUse1","homeUse1Body","/outfits"],["wardrobe","homeUse2","homeUse2Body","/shopping-check"],["travel","homeUse3","homeUse3Body","/travel-capsule"]] as const;
  return <>
    <section className="site-hero site-container">
      <div className="site-hero-copy"><span className="site-kicker">{m("eyebrow")}</span><h1>{m("hero")} <em>{m("heroEm")}</em></h1><p>{m("homeLead")}</p>
        <div className="site-hero-actions"><StartLink signedIn={signedIn}/><a className="site-button site-button-secondary" href="#how-it-works">{m("homeHow")}</a></div>
        <small>{m("promise")}</small>
      </div>
      <figure className="site-editorial"><img src="/style-editorial.jpg" width="1200" height="1200" alt="" fetchPriority="high" decoding="async"/><figcaption><span>SWATCHWELL.</span><span>{m("eyebrow")}</span></figcaption></figure>
    </section>
    <div className="site-container site-trust-strip" aria-label="Swatchwell"><span>{m("homeTrust1")}</span><span>{m("homeTrust2")}</span><span>{m("homeTrust3")}</span></div>
    <section id="how-it-works" className="site-section site-container site-method">
      <div className="site-section-heading"><span className="site-kicker">{m("homeStepsKicker")}</span><h2>{m("homeStepsTitle")}</h2><p>{m("homeStepsBody")}</p></div>
      <ol className="site-step-grid">{steps.map(([number,icon,title,body])=><li key={number}><div className="site-step-top"><span>{number}</span><FeatureIcon kind={icon}/></div><h3>{m(title)}</h3><p>{m(body)}</p></li>)}</ol>
    </section>
    <section className="site-container site-section"><div className="site-section-heading site-section-heading-row"><div><span className="site-kicker">{m("core")}</span><h2>{m("homeFreeTitle")}</h2><p>{m("homeFreeBody")}</p></div><a className="site-text-link" href="/product">{m("explore")} <Icon name="arrow-up-right"/></a></div><FeatureCards/></section>
    <section className="site-container site-section site-product-preview site-home-preview"><WardrobePreview/><div><span className="site-kicker">{m("product")}</span><h2>{m("productTitle")}</h2><p>{m("productBody")}</p><a className="site-button site-button-secondary" href="/product">{m("explore")} <Icon name="arrow-up-right"/></a></div></section>
    <section className="site-container site-section site-colour-editorial">
      <div className="site-editorial-visual"><div className="site-editorial-swatches" aria-hidden="true"><div style={{background:"#28394d"}}/><div style={{background:"#f6f0df"}}/><div style={{background:"#bbab8d"}}/></div><div className="site-editorial-outfit"><GarmentArt kind="jacket" colour="#28394d"/><GarmentArt kind="shirt" colour="#f6f0df"/><GarmentArt kind="trousers" colour="#bbab8d"/></div><span>{m("preview")}</span></div>
      <div className="site-editorial-copy"><span className="site-kicker">{m("homeEditorialKicker")}</span><h2>{m("homeEditorialTitle")}</h2><p>{m("homeEditorialBody")}</p><small>{m("homeEditorialNote")}</small><a className="site-text-link" href="/color-analysis">{t("Color analysis")} <Icon name="arrow-up-right"/></a></div>
    </section>
    <section className="site-container site-section"><div className="site-section-heading site-section-heading-row"><div><span className="site-kicker">SWATCHWELL PREMIUM</span><h2>{m("homePremiumTitle")}</h2><p>{m("homePremiumBody")}</p></div><a className="site-text-link" href="/pricing">{m("homeCompare")} <Icon name="arrow-up-right"/></a></div><FeatureCards premium/></section>
    <section className="site-container site-section"><div className="site-section-heading"><span className="site-kicker">{m("solutions")}</span><h2>{m("homeUseTitle")}</h2></div><div className="site-use-grid">{uses.map(([icon,title,body,href])=><article key={title}><FeatureIcon kind={icon}/><h3>{m(title)}</h3><p>{m(body)}</p><a className="site-text-link" href={href}>{m("openFeature")} <Icon name="arrow-up-right"/></a></article>)}</div></section>
    <section className="site-container site-section site-home-pricing"><div className="site-section-heading"><span className="site-kicker">{m("pricing")}</span><h2>{m("homePlanTitle")}</h2><p>{m("homePlanBody")}</p></div>
      <div className="site-pricing-grid">
        <article className="site-price-card"><span className="site-kicker">{m("individual")}</span><h3>{m("freePlan")}</h3><p>{m("freeBody")}</p><div className="site-price"><strong>{m("freePrice")}</strong><span> / {m("month")}</span></div><ul>{freeFeatures.map(feature=><li key={feature.page}>{t(feature.page)}</li>)}</ul><StartLink signedIn={signedIn}/></article>
        <article className="site-price-card site-price-premium"><span className="site-kicker">{m("individual")}</span><h3>Premium</h3><p>{m("premiumBody")}</p><div className="site-price"><strong>{m("premiumPrice")}</strong><span> / {m("month")}</span></div><strong className="site-plan-included">{m("included")}</strong><ul>{paidFeatures.map(feature=><li key={feature.page}>{t(feature.page)}</li>)}</ul><a className="site-button" href="/pricing">{m("homeCompare")} <Icon name="arrow-right"/></a><p className="site-billing-note">{m("billing")}</p></article>
      </div>
    </section>
    <section className="site-container site-section site-faq"><div className="site-section-heading"><span className="site-kicker">FAQ</span><h2>{m("homeFaqTitle")}</h2></div>{([["q1","a1"],["q2","a2"],["q3","a3"],["homeQ5","homeA5"],["homeQ6","homeA6"],["q4","a4"]] as const).map(([q,a])=><details key={q}><summary>{m(q)}</summary><p>{m(a)}</p></details>)}</section>
    <section className="site-container site-section site-trust-copy"><div><span className="site-kicker">SWATCHWELL.</span><h2>{m("homeTrustTitle")}</h2><p>{m("homeTrustBody")}</p></div><a className="site-text-link" href="/privacy">{m("homeSeePrivacy")} <Icon name="arrow-up-right"/></a></section>
    <EndCta signedIn={signedIn}/>
  </>;
}
function Product({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <><Intro kicker="product" title="productTitle" body="productBody"/><section className="site-container site-section site-product-preview"><WardrobePreview/><div><span className="site-kicker">{m("core")}</span><h2>{m("pillars")}</h2><p>{m("heroBody")}</p><StartLink signedIn={signedIn}/></div></section><section className="site-container site-section"><h2 className="site-section-title">{m("core")}</h2><FeatureCards/></section><section className="site-container site-section"><h2 className="site-section-title">{m("premium")}</h2><FeatureCards premium/></section><EndCta signedIn={signedIn}/></>;
}
function Solutions({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <><Intro kicker="solutions" title="solutionsTitle" body="solutionsBody"/><section className="site-container site-section site-feature-grid">{([["outfit","everyday","everydayBody","/outfits"],["wardrobe","mindful","mindfulBody","/wardrobe"],["travel","journey","journeyBody","/travel-capsule"]] as const).map(([icon,title,body,href])=><article className="site-feature-card" key={title}><FeatureIcon kind={icon}/><h3>{m(title)}</h3><p>{m(body)}</p><a href={href}>{m("openFeature")} <Icon name="arrow-up-right"/></a></article>)}</section><EndCta signedIn={signedIn}/></>;
}
function Pricing({signedIn}:{signedIn:boolean}){
  const {t}=useI18n(),m=useMarketingText();
  return <><Intro kicker="pricing" title="pricingTitle" body="pricingBody"/><section className="site-container site-section"><span className="site-kicker">{m("individual")}</span><div className="site-pricing-grid">
    <article className="site-price-card"><span className="site-kicker">{m("individual")}</span><h2>{m("freePlan")}</h2><p>{m("freeBody")}</p><div className="site-price"><strong>{m("freePrice")}</strong><span> / {m("month")}</span></div><StartLink signedIn={signedIn}/><ul>{freeFeatures.map(feature=><li key={feature.page}>{t(feature.page)}</li>)}</ul></article>
    <article className="site-price-card site-price-premium"><span className="site-kicker">{m("individual")}</span><h2>Premium</h2><p>{m("premiumBody")}</p><div className="site-price"><strong>{m("premiumPrice")}</strong><span> / {m("month")}</span></div><a className="site-button" href={signedIn?"/settings":authHref("Create account","/settings")}>{m("manage")} <span aria-hidden="true"><Icon name="arrow-right"/></span></a><p className="site-billing-note">{m("billing")}</p><strong className="site-plan-included">{m("included")}</strong><ul>{paidFeatures.map(feature=><li key={feature.page}>{t(feature.page)}</li>)}</ul></article>
  </div><div className="site-team-note"><h3>{m("teams")}</h3><p>{m("teamsBody")}</p></div></section><section className="site-container site-section"><h2 className="site-section-title">{m("comparison")}</h2><div className="site-comparison"><table><thead><tr><th scope="col">{m("product")}</th><th scope="col">{m("freePlan")}</th><th scope="col">Premium</th></tr></thead><tbody>{[...freeFeatures,...paidFeatures].map((feature,index)=><tr key={feature.page}><th scope="row">{t(feature.page)}</th><td>{index<freeFeatures.length?m("includedLabel"):m("notIncluded")}</td><td>{m("includedLabel")}</td></tr>)}</tbody></table></div></section></>;
}
function Resources({signedIn}:{signedIn:boolean}){
  const m=useMarketingText();
  return <><Intro kicker="resources" title="resourcesTitle" body="resourcesBody"/><section className="site-container site-section site-faq">{([["q1","a1"],["q2","a2"],["q3","a3"],["q4","a4"]] as const).map(([q,a])=><details key={q}><summary>{m(q)}</summary><p>{m(a)}</p></details>)}<div className="site-team-note"><h3>{m("legal")}</h3><div className="site-legal-links"><LegalLinks/></div></div></section><EndCta signedIn={signedIn}/></>;
}
export default function MarketingSite({page,signedIn,onLanguage,children}:{page:PublicPage;signedIn:boolean;onLanguage:(language:Language)=>void;children?:ReactNode}){
  const m=useMarketingText();
  return <div className="site-shell"><a className="site-skip" href="#site-content">{m("skip")}</a><SiteHeader page={page} signedIn={signedIn} onLanguage={onLanguage}/><main id="site-content" className="site-main">
    {page==="Home"?<Home signedIn={signedIn}/>:page==="Product"?<Product signedIn={signedIn}/>:page==="Solutions"?<Solutions signedIn={signedIn}/>:page==="Pricing"?<Pricing signedIn={signedIn}/>:page==="Resources"?<Resources signedIn={signedIn}/>:children}
    </main><SiteFooter/></div>;
}
