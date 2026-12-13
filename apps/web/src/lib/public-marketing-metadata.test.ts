import {describe,expect,it} from "vitest";
import {MARKETING_PATHS,publicMarketingMetadata,renderPublicMarketingHtml} from "./public-marketing-metadata.mjs";
import {PRIMARY_SITE_ORIGIN} from "./site-origins";
import {ROUTES} from "./routes";

const shell='<html><head><title>Old title</title><meta name="description" content="Old description" /><meta name="referrer" content="no-referrer" /><meta property="og:title" content="Old" /><link rel="canonical" href="https://old.invalid/"><script type="module" src="/assets/app-hash.js"></script></head><body><div id="root"></div></body></html>';

describe("public marketing metadata",()=>{
  it("matches the five public marketing routes and the canonical production origin",()=>{
    expect(MARKETING_PATHS).toEqual([ROUTES.Home,ROUTES.Product,ROUTES.Solutions,ROUTES.Resources,ROUTES.Pricing]);
    for(const path of MARKETING_PATHS)expect(publicMarketingMetadata(path)?.url).toBe(PRIMARY_SITE_ORIGIN+path);
  });
  it("generates one canonical, description and social card without altering the app entry",()=>{
    for(const path of MARKETING_PATHS){
      const html=renderPublicMarketingHtml(shell,path);
      expect(html).toContain('href="'+PRIMARY_SITE_ORIGIN+path+'"');
      expect(html).toContain('property="og:image" content="'+PRIMARY_SITE_ORIGIN+'/style-editorial.jpg"');
      expect(html.match(/<title>/g)).toHaveLength(1);
      expect(html.match(/name="description"/g)).toHaveLength(1);
      expect(html.match(/property="og:title"/g)).toHaveLength(1);
      expect(html.match(/rel="canonical"/g)).toHaveLength(1);
      expect(html).not.toContain("Old");
      expect(html).toContain('name="referrer" content="no-referrer"');
      expect(html).toContain('src="/assets/app-hash.js"');
      expect(html).toContain('<div id="root"></div>');
      expect(renderPublicMarketingHtml(html,path)).toContain('property="og:url" content="'+PRIMARY_SITE_ORIGIN+path+'"');
    }
  });
  it("never creates metadata for protected routes, unknown paths or URL parameters",()=>{
    for(const path of ["/login","/register","/wardrobe","/withdraw","/privacy","/auth/callback","/?code=private","/product?user=private","__proto__","/unknown"]){
      expect(publicMarketingMetadata(path)).toBeNull();
      expect(()=>renderPublicMarketingHtml(shell,path)).toThrow();
    }
  });
  it("supports the four display languages without changing canonical URLs",()=>{
    expect(publicMarketingMetadata("/","nl")?.title).toContain("De outfit van morgen");
    expect(publicMarketingMetadata("/","fr")?.locale).toBe("fr_BE");
    expect(publicMarketingMetadata("/","de")?.locale).toBe("de_DE");
    expect(publicMarketingMetadata("/pricing","nl")?.url).toBe(PRIMARY_SITE_ORIGIN+"/pricing");
  });
});
