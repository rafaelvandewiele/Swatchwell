import {describe,it,expect} from "vitest";
import {suggestProductFromLink} from "./product-link-hints";
import {normalizeProductSourceUrl,normalizePrivateImportRequestUrl,sameProductSourceUrl} from "./product-source";
import {isActiveImportUrl} from "./retailer-release";
import {productLinkRelation,normalizePrivateImportRequestUrl as edgeRequest,productSourceUrl as edgeSource} from "../../../supabase/functions/import-wardrobe-product/product-evidence.ts";
const torfs="https://www.torfs.be/nl/heren/schoenen/sneakers/lage-sneakers/nike-air-max-witte-sneakers/372919.html";
const arket="https://www.arket.com/en-nl/children/staples/tshirts/product/crew-neckt-shirt-lightblue-0630665125/";
const ralph="https://www.ralphlauren.be/en/custom-fit-striped-oxford-shirt-3616856125179.html";
const bijenkorf="https://www.debijenkorf.be/d/river-woods-polo-met-stretch-4593029728-459302973000000";
describe("Reviewed independent retailer URLs",()=>{
  it("uses Torfs article identity, preserves the pasted size-qualified path and never guesses a composite colour",()=>{
    const size=torfs.replace("372919.html","37291908.html"),other=torfs.replace("372919","372918");
    expect(suggestProductFromLink(torfs)).toMatchObject({sourceUrl:torfs,category:"Shoes"});
    expect(suggestProductFromLink(size)?.color).toBeUndefined();
    expect(suggestProductFromLink(size)?.brand).toBeUndefined();
    expect(normalizeProductSourceUrl(size)).toBe(size);
    expect(normalizePrivateImportRequestUrl(size)).toBe(size);
    expect(edgeRequest(size)).toBe(size);
    expect(sameProductSourceUrl(torfs,size)).toBe(true);
    expect(productLinkRelation([size],new URL(torfs))).toBe("exact");
    expect(sameProductSourceUrl(torfs,other)).toBe(false);
    expect(productLinkRelation([other],new URL(torfs))).not.toBe("exact");
    expect(sameProductSourceUrl(torfs,"https://www.torfs.be/nl/reviewed-article/372919")).toBe(false);
    const nav=torfs+"?cgid=Heren-Schoenen-Sneakers-Lagesneakers&utm_source=fixture";
    expect(normalizePrivateImportRequestUrl(nav)).toBe(torfs);
    expect(edgeRequest(nav)).toBe(torfs);
    expect(productLinkRelation([nav],new URL(torfs))).toBe("exact");
    expect(suggestProductFromLink(torfs.replace("nike-air-max-witte-sneakers","polo-ralph-lauren-sneakers"))?.category).toBe("Shoes");
  });
  it("keeps all ten ARKET colour/article digits, supports the older breadcrumb form and isolates markets",()=>{
    const direct=arket.replace("children/staples/tshirts/","");
    expect(suggestProductFromLink(arket)).toMatchObject({sourceUrl:arket,category:"T-shirts",brand:"ARKET"});
    expect(suggestProductFromLink(direct)?.category).toBe("T-shirts");
    expect(sameProductSourceUrl(arket,direct)).toBe(true);
    expect(productLinkRelation([direct],new URL(arket))).toBe("exact");
    for(const different of [direct.replace("0630665125","0630665001"),direct.replace("en-nl","en-se")]){
      expect(sameProductSourceUrl(arket,different)).toBe(false);
      expect(productLinkRelation([different],new URL(arket))).not.toBe("exact");
    }
  });
  it.each([torfs,arket])("rejects ambiguous selectors before stripping them: %s",page=>{
    for(const query of ["?variant=42","?color=blue","?token=secret","?color=blue#detail","?cgid=unknown"]){
      const bad=page+query;
      expect(normalizeProductSourceUrl(bad)).toBeNull();
      expect(edgeSource(bad)).toBeNull();
      expect(normalizePrivateImportRequestUrl(bad)).toBeNull();
      expect(edgeRequest(bad)).toBeNull();
      expect(sameProductSourceUrl(page,bad)).toBe(false);
      expect(productLinkRelation([bad],new URL(page))).not.toBe("exact");
    }
  });
  it("recognises Ralph Lauren's full GTIN without merging a different style or market",()=>{
    expect(suggestProductFromLink(ralph)).toMatchObject({sourceUrl:ralph,category:"Shirts",brand:"Ralph Lauren",pattern:"striped"});
    expect(suggestProductFromLink(ralph)?.color).toBeUndefined();
    expect(suggestProductFromLink(ralph.replace("5179","5178"))).toBeNull();
    expect(sameProductSourceUrl(ralph,ralph.replace("3616856125179","100032682"))).toBe(false);
    expect(sameProductSourceUrl(ralph,"https://www.ralphlauren.be/fr/chemise-oxford-a-rayures-coupe-ajustee-3616856125179.html")).toBe(false);
  });
  it("recognises River Woods and Ralph Lauren through de Bijenkorf without conflating variants or treating the marketplace as a brand",()=>{
    const grey=bijenkorf.replace("973000000","973500000");
    expect(suggestProductFromLink(bijenkorf)).toMatchObject({sourceUrl:bijenkorf,category:"Polo shirts",brand:"River Woods"});
    expect(suggestProductFromLink(grey)?.color).toBeUndefined();
    expect(sameProductSourceUrl(bijenkorf,grey)).toBe(false);
    const shirt="https://www.debijenkorf.be/d/ralph-lauren-custom-fit-overhemd-van-linnen-6774035238-677403553700000";
    expect(suggestProductFromLink(shirt)).toMatchObject({category:"Shirts",brand:"Ralph Lauren"});
    expect(suggestProductFromLink(shirt.replace("ralph-lauren-",""))?.brand).toBeUndefined();
  });
  it.each([torfs,arket,ralph,bijenkorf])("does not grant automatic import or accept a spoofed host: %s",page=>{
    expect(isActiveImportUrl(page)).toBe(false);
    const fake=new URL(page);fake.hostname+=".example.org";
    expect(suggestProductFromLink(fake.href)).toBeNull();
    expect(suggestProductFromLink(new URL("/account",page).href)).toBeNull();
  });
});
