import {describe,it,expect} from "vitest";
import {asicsArticle,knownIndependentListing,independentSearchUrl,uniqueIndependentListing,matchesAsicsArticle} from "./asics-independent";
const article="1203A609-115";
const url=new URL("https://www.asics.com/be/nl-be/gel-1130/p/"+article+".html");
const product={vendor:"ASICS",variants:[{sku:article+"-55"},{sku:article+"-10.5"},{sku:article}]};
describe("independent exact ASICS article matching",()=>{
  it("recognises exact article and colour only",()=>{
    expect(asicsArticle(url)).toBe(article);
    for(const input of [url.href+"?color=999",url.href+"#photo",url.href.replace("www.asics.com","www.asics.com.evil.example"),url.href.replace("-115",""),url.href.replace("https:","http:")])expect(asicsArticle(new URL(input))).toBeNull();
    expect(knownIndependentListing(article)?.hostname).toBe("www.notre-shop.com");
    expect(knownIndependentListing("1203A609-999")).toBeNull();
    expect(independentSearchUrl(article)?.searchParams.get("q")).toBe(article);
    expect(independentSearchUrl("https://evil.example/")).toBeNull();
  });
  it("requires independent product identity rather than a similar title",()=>{
    expect(matchesAsicsArticle(product,article)).toBe(true);
    for(const p of [{...product,vendor:"Other"},{...product,variants:[]},{...product,variants:[{sku:"1203A609-999-55"}]},{...product,variants:[{sku:article},{sku:"1203A609-999"}]},{...product,variants:[{sku:article+"-fake"}]},{...product,variants:[{}]}])expect(matchesAsicsArticle(p,article)).toBe(false);
  });
  it("never trusts a returned URL or ambiguous results",()=>{
    const result=(products:unknown[])=>({resources:{results:{products}}});
    const candidate={vendor:"ASICS",handle:"gel-1130-white-storm-cloud",url:"https://evil.example/"};
    expect(uniqueIndependentListing(result([candidate]))?.href).toBe("https://www.notre-shop.com/products/gel-1130-white-storm-cloud");
    expect(uniqueIndependentListing(result([candidate,{...candidate,handle:"other-colour"}]))).toBeNull();
    expect(uniqueIndependentListing(result([{...candidate,handle:"../account"}]))).toBeNull();
    expect(uniqueIndependentListing(result([{...candidate,vendor:"Other"}]))).toBeNull();
  });
});
