import { describe,expect,it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../../lib/i18n";
import MarketingSite,{paidFeatures,WardrobePreview} from "./MarketingSite";
import { PREMIUM_FEATURES } from "../premium/premium-access";
import type { PublicPage } from "../../lib/routes";
import { marketingText } from "./marketing-copy";

function render(page:PublicPage,signedIn=false){
  return renderToStaticMarkup(createElement(I18nProvider,{children:createElement(MarketingSite,{page,signedIn,onLanguage:()=>{}})}));
}
describe("public marketing site",()=>{
  it("shows a real product homepage instead of the private app shell",()=>{
    const html=render("Home");
    expect(html).toContain("<h1>A full wardrobe. <em>Nothing to wear?</em></h1>");
    expect(html).toContain('src="/logo.png"');
    expect(html).not.toContain('src="/logo-full.svg"');
    expect(html).toContain("Swatchwell — Tomorrow&#x27;s outfit starts today.");
    expect(html).toContain('class="brand-lockup-slogan"');
    expect(html.match(/<h1[^>]*>.*?<\/h1>/)?.[0]).not.toContain("starts today.");
    expect(html.match(/<footer[\s\S]*?<\/footer>/)?.[0]).toContain('class="brand-lockup-slogan"');
    expect(html).toContain('brand-lockup--compact-mobile');
    expect(html).toContain("ILLUSTRATIVE WARDROBE");
    expect(html).toContain('src="/style-editorial.jpg"');
    expect(html).toContain("See your colours come together.");
    expect(html).toContain("aria-pressed=\"true\"");
    expect(html).toContain("site-demo-controls");
    expect(html).not.toContain("Unlock all colours");
    expect(html).toContain("New Premium subscriptions are temporarily unavailable.");
    expect(html).not.toContain("site-demo-select-wrap");
    expect(html).toContain("language-menu--up");
    expect(html).toContain("Classic contrast");
    expect(html).not.toContain("site-solution-explorer");
    expect(html).toContain("site-problem-story");
    expect(html).not.toContain("site-preview-pieces");
    expect(html).toContain('class="navigation-disclosure site-mobile-disclosure');
    expect(html).toContain('href="/product"');
    expect(html).toContain('href="/pricing"');
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/register"');
    expect(html).not.toContain('class="app-shell"');
  });
  it("keeps the authentication illustration non-interactive",()=>{
    const html=renderToStaticMarkup(createElement(I18nProvider,{children:createElement(WardrobePreview,{interactive:false})}));
    expect(html).toContain("site-demo-static");
    expect(html).not.toContain("site-demo-controls");
    expect(html).not.toContain("site-demo-presets");
    expect(html).not.toContain('href="/colour-combinations"');
  });
  it("renders a closed, keyboard-accessible navigation disclosure and vector arrows",()=>{
    const html=render("Home");
    expect(html).toContain('aria-expanded="false"');
    const panelId=html.match(/class="disclosure-trigger"[^>]*aria-controls="([^"]+)"/)?.[1];
    expect(panelId).toBeTruthy();
    expect(html).toContain('id="'+panelId+'" class="disclosure-panel" hidden=""');
    expect(html).toContain('class="ui-icon"');
    expect(html).not.toContain("↗");
    expect(html).toContain("Nederlands");
    expect(html).toContain("Français");
  });
  it("replaces login and registration actions with dashboard navigation when signed in",()=>{
    for(const page of ["Home","Product","Solutions","Resources","Pricing"] as const){
      const html=render(page,true);
      expect(html).toContain('href="/dashboard"');
      expect(html).not.toContain('href="/login"');
      expect(html).not.toContain('href="/register');
    }
  });
  it("lists the free plan and existing Premium features without offering a new subscription",()=>{
    const html=render("Pricing");
    expect(html).toContain("€0");
    expect(html).not.toContain("€2.99");
    expect(html).toContain("New subscriptions paused");
    expect(html).toContain("Manage existing subscription");
    expect(html).toContain("Team plans are not available.");
    expect(html).not.toContain('href="/register?next=%2Fsettings"');
    expect(html).toContain('href="/login?next=%2Fsettings"');
    expect(render("Pricing",true)).toContain('href="/settings"');
    expect(paidFeatures.map(feature=>feature.page).sort()).toEqual(Object.keys(PREMIUM_FEATURES).sort());
    for(const feature of paidFeatures)expect(html).toContain(feature.page);
  });
  it("keeps product, solutions and resources separate and actionable",()=>{
    expect(render("Product")).toContain('href="/weekly-planner"');
    const solutions=render("Solutions");
    for (const route of ["/outfits","/wardrobe","/color-analysis","/colour-combinations","/weekly-planner","/wardrobe-insights","/shopping-check","/style-profiles","/outfit-history","/travel-capsule"]) expect(solutions).toContain('href="'+route+'"');
    expect(solutions).toContain("Know before you buy");
    expect(solutions).toContain("Dress for the occasion");
    const resources=render("Resources");
    expect(resources).toContain("<details>");
    expect(resources).not.toContain("site-solution-explorer");
    expect(resources.indexOf("site-start-guide")).toBeLessThan(resources.indexOf("site-faq-layout"));
    expect(resources.indexOf("site-faq-layout")).toBeLessThan(resources.indexOf("site-resources-legal"));
    expect(solutions).toContain("site-solution-explorer");
    expect(solutions).not.toContain("site-live-demo");
    expect(render("Product")).toContain("site-feature-detail");
    for(const href of ["/privacy","/terms","/cookies","/subscription-policy","/acceptable-use","/legal-notice"]){
      expect(render("Home")).toContain('href="'+href+'"');
      expect(render("Resources")).toContain('href="'+href+'"');
    }
  });
  it("localises public price and navigation copy in all four languages",()=>{
    expect(marketingText("en","premiumPrice")).toBe("New subscriptions paused");
    expect(marketingText("nl","hero")+" "+marketingText("nl","heroEm")).toBe("Een volle kledingkast. Niets om aan te trekken?");
    expect(marketingText("nl","brandTagline")).toBe("De outfit van morgen begint vandaag.");
    expect(marketingText("nl","premiumPrice")).toBe("Nieuwe abonnementen gepauzeerd");
    for(const language of ["en","nl","fr","de"] as const){
      expect(marketingText(language,"premiumPrice")).not.toMatch(/2[,.]99/);
      expect(marketingText(language,"pricingBody")).not.toMatch(/2[,.]99/);
    }
    expect(marketingText("fr","month")).toBe("par mois");
    expect(marketingText("de","month")).toBe("pro Monat");
  });
});
