import {describe,it,expect} from "vitest";
import {matchesImportedProductRequest} from "./product-source";
import {isKnownRetailerNavigation} from "./retailer-navigation";
import {fullSizeImportedPhotoDimensions,normalizeEncodedProductPhoto,probeImportedProductPhoto} from "./import-photo";
const source="https://www.brooklyn.be/products/fixture-shirt?variant=102&color=blue";
const photo={contentType:"image/jpeg",base64:"/9j/AQI="};
describe("exact import request and photo boundaries",()=>{
 it("accepts only the requested primary variant and canonical aliases",()=>{
  expect(matchesImportedProductRequest(source,{sourceUrl:"https://brooklyn.be/products/fixture-shirt/?color=blue&variant=102&utm_source=fixture"})).toBe(true);
  for(const bad of [source.replace("102","103"),source.replace("blue","red"),source.replace("fixture-shirt","other-shirt"),source.replace("brooklyn.be","example.com"),source+"&token=secret",source+"&variant=102",source+"#fragment",null])expect(matchesImportedProductRequest(source,{sourceUrl:bad,matchedSourceUrl:source})).toBe(false);
  expect(matchesImportedProductRequest(source+"&unknown=1",{sourceUrl:source})).toBe(false);
 });
 it("recognises only active storefront roots, never a valid garment path",()=>{
  for(const host of ["amiparis.com","arte-antwerp.com","bellerose.com","brooklyn.be","charlestyrwhitt.com","ctshirts.com","colorfulstandard.com","danjohn.com","e5.be","e5mode.be","no-excess.com","uniqlo.com"])for(const prefix of ["","www."]){
    expect(isKnownRetailerNavigation("https://"+prefix+host+"/")).toBe(true);
    expect(isKnownRetailerNavigation(new URL("https://"+prefix+host+"/products/fixture"))).toBe(false);
  }
  for(const bad of [null,"https://www.zalando.be/","https://brooklyn.be.evil.example/","http://brooklyn.be/","https://user@brooklyn.be/","https://brooklyn.be:444/"])expect(isKnownRetailerNavigation(bad)).toBe(false);
 });
 it("enforces exact encoded and decoded size bounds",()=>{
  expect(normalizeEncodedProductPhoto(photo)).toEqual(photo);
  expect(normalizeEncodedProductPhoto({...photo,base64:"A".repeat(2666668)})).toBeNull();
  expect(normalizeEncodedProductPhoto({...photo,base64:"A".repeat(2666667)+"="})).not.toBeNull();
  for(const bad of [{width:599,height:1000},{width:800,height:999},{width:12000,height:12000},{width:12001,height:1000},{width:1200.5,height:1800},{width:NaN,height:1800}])expect(fullSizeImportedPhotoDimensions(bad)).toBeUndefined();
  expect(fullSizeImportedPhotoDimensions({width:1200,height:1800})).toEqual({width:1200,height:1800});
 });
 it("keeps a bounded inline photo only after a successful platform size probe",async()=>{
  const valid=await probeImportedProductPhoto(photo,async uri=>{expect(uri).toBe("data:image/jpeg;base64,"+photo.base64);return {width:1200,height:1800};});
  expect(valid?.dimensions).toEqual({width:1200,height:1800});
  expect(await probeImportedProductPhoto(photo,async()=>({width:40,height:40}))).toBeNull();
  expect(await probeImportedProductPhoto(photo,async()=>{throw Error("decode failed");})).toBeNull();
  expect(await probeImportedProductPhoto(photo,()=>new Promise(()=>{}),5)).toBeNull();
  expect(await probeImportedProductPhoto({contentType:"image/svg+xml",base64:"AAAA"},async()=>{throw Error("unexpected probe");})).toBeNull();
 });
});
