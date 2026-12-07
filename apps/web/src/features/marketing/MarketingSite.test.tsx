import { describe,expect,it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../../lib/i18n";
import MarketingSite,{paidFeatures} from "./MarketingSite";
import { PREMIUM_FEATURES } from "../premium/premium-access";
import type { PublicPage } from "../../lib/routes";
import { marketingText } from "./marketing-copy";

function render(page:PublicPage,signedIn=false){
  return renderToStaticMarkup(createElement(I18nProvider,{children:createElement(MarketingSite,{page,signedIn,onLanguage:()=>{}})}));
}
describe("public marketing site",()=>{
  it("shows a real product homepage instead of the private app shell",()=>{
    const html=render("Home");
    expect(html).toContain("Wear more of what");
    expect(html).toContain("you already own.");
    expect(html).toContain("ILLUSTRATIVE WARDROBE");
    expect(html).toContain('src="/style-editorial.jpg"');
    expect(html).toContain('class="navigation-disclosure site-mobile-disclosure');
    expect(html).toContain('href="/product"');
    expect(html).toContain('href="/pricing"');
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/register"');
    expect(html).not.toContain('class="app-shell"');
    expect(html).toContain('id="how-it-works"');
    expect(html).toContain("Understand the combination");
    expect(html).toContain("A useful wardrobe foundation");
    expect(html).toContain("Good to know before you start");
    expect(html).toContain("€2.99");
    expect(html).toContain('href="/shopping-check"');
    expect(html).toContain('href="/travel-capsule"');
    expect((html.match(/<h1(?:\s|>)/g)??[]).length).toBe(1);
  });
  it("renders a closed, keyboard-accessible navigation disclosure and vector arrows",()=>{
    const html=render("Home");
    expect(html).toContain('aria-expanded="false"');
    const panelId=html.match(/aria-controls="([^"]+)"/)?.[1];
    expect(panelId).toBeTruthy();
    expect(html).toContain('id="'+panelId+'" class="disclosure-panel" hidden=""');
    expect(html).toContain('class="ui-icon"');
    expect(html).not.toContain("↗");
  });
  it("replaces login and registration actions with dashboard navigation when signed in",()=>{
    for(const page of ["Home","Product","Solutions","Resources","Pricing"] as const){
      const html=render(page,true);
      expect(html).toContain('href="/dashboard"');
      expect(html).not.toContain('href="/login"');
      expect(html).not.toContain('href="/register');
    }
  });
  it("lists the actual Free and Premium plans and never advertises an invented team plan",()=>{
    const html=render("Pricing");
    expect(html).toContain("€0");
    expect(html).toContain("€2.99");
    expect(html).toContain("per month");
    expect(html).toContain("Team plans are not available.");
    expect(html).toContain('href="/register?next=%2Fsettings"');
    expect(render("Pricing",true)).toContain('href="/settings"');
    expect(paidFeatures.map(feature=>feature.page).sort()).toEqual(Object.keys(PREMIUM_FEATURES).sort());
    for(const feature of paidFeatures)expect(html).toContain(feature.page);
  });
  it("keeps product, solutions and resources separate and actionable",()=>{
    expect(render("Product")).toContain('href="/weekly-planner"');
    expect(render("Solutions")).toContain('href="/travel-capsule"');
    expect(render("Resources")).toContain("<details>");
    const resources=render("Resources");
    for (const path of ["/privacy","/terms","/cookies","/subscription-policy","/acceptable-use","/legal-notice"]) expect(resources).toContain('href="'+path+'"');
  });
  it("localises public price and navigation copy in all four languages",()=>{
    expect(marketingText("en","premiumPrice")).toBe("€2.99");
    expect(marketingText("nl","premiumPrice")).toBe("€2,99");
    expect(marketingText("fr","month")).toBe("par mois");
    expect(marketingText("de","month")).toBe("pro Monat");
  });
});
