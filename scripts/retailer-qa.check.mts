import {pullbearInvalidSelection,pullbearColourParameter} from "../supabase/functions/import-wardrobe-product/pullbear-selection.ts";
import { columbiaStyle, columbiaSelection, columbiaSizeNavigation } from "../supabase/functions/import-wardrobe-product/columbia-selection.ts";
import { verifiedProductIdentity } from "./retailer-qa-identity.mts";
import { productLinkRelation } from "../supabase/functions/import-wardrobe-product/product-evidence.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { retailers } from "../supabase/functions/import-wardrobe-product/retailers.ts";
import { CATALOG_RETAILER_NAMES } from "../packages/shared/src/retailer-directory.ts";
import { ACTIVE_IMPORT_RETAILER_IDS } from "../packages/shared/src/retailer-release.ts";
import { newBalanceStyleParameter, newBalanceProductRoute, newBalanceSelection } from "../supabase/functions/import-wardrobe-product/fashion-article.ts";

type QARecord={id:string;name:string;reviewedOn:string;sample:null|{url:string;evidence:string;observedOn:string;expectedTitle:string|null;expectedCategory:string|null;variantEvidence:string|null;expectedImportName?:string|null;expectedVariant?:string|null};historical:{date:string;diagnosticStatus:string;invalidSample?:string}[];verification:{status:string;reason:string|null;verifiedAt:string|null;productResponse:null|{http:number;name:string;category:string;variant:string;sourceUrl:string;reviewReference:string};photo:null|{decodedWidth:number;decodedHeight:number;view:string;correctVariant:boolean};savedAndReloaded:boolean|null}};
const ledger=JSON.parse(readFileSync(new URL("../docs/retailer-qa-state.json",import.meta.url),"utf8")) as {schemaVersion:number;retailers:QARecord[]};
const date=(v:unknown)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
function validSource(value:string,hosts:readonly string[]){
  const url=new URL(value);
  return url.protocol==="https:"&&hosts.includes(url.hostname)&&!url.username&&!url.password&&!url.port&&!url.hash&&url.pathname!=="/"&&
    !/%(?:2f|5c|00|2e)/i.test(url.pathname)&&!pullbearInvalidSelection(url)&&(!newBalanceProductRoute(url)||!!newBalanceSelection(url)?.style)&&(!columbiaStyle(url)||!!columbiaSelection(url)?.colour)&&[...url.searchParams.keys()].every(key=>/^(?:color|colour|colorid|variant|colordisplaycode|sku|pelement|v1|swatch|cgid|number|dwvar_[a-z0-9]+_color)$/i.test(key)||newBalanceStyleParameter(url,key)||columbiaSizeNavigation(url,key)||pullbearColourParameter(url,key));
}
test("every supported retailer has exactly one dated QA record and no unproven live pass",()=>{
  assert.equal(ledger.schemaVersion,1);
  assert.deepEqual(ledger.retailers.map(r=>r.id).sort(),Object.keys(retailers).sort());
  assert.deepEqual(ledger.retailers.map(r=>r.name).sort(),[...CATALOG_RETAILER_NAMES].sort());
  const ids=new Set<string>();
  for(const entry of ledger.retailers){
    const retailer=retailers[entry.id];
    assert.ok(retailer&&!ids.has(entry.id),entry.id);
    ids.add(entry.id);
    assert.ok(date(entry.reviewedOn),entry.id);
    if(entry.sample){
      assert.ok(validSource(entry.sample.url,retailer.pages),entry.id+" sample URL");
      assert.ok(date(entry.sample.observedOn)&&entry.sample.observedOn<=entry.reviewedOn,entry.id+" sample date");
      assert.notEqual(entry.verification.reason,"representative_product_not_established",entry.id+" stale missing-reference reason");
      assert.ok(["documented_public_product","historical_diagnostic_input"].includes(entry.sample.evidence));
    }
    for(const historical of entry.historical){
      assert.ok(date(historical.date));
      assert.ok(["complete","partial","unclassified","no_product_link","unavailable"].includes(historical.diagnosticStatus));
    }
    const v=entry.verification;
    if(v.status==="unverified"){
      assert.ok(v.reason,entry.id+" reason");
      assert.equal(v.verifiedAt,null);
      assert.equal(v.productResponse,null);
      assert.equal(v.photo,null);
      assert.equal(v.savedAndReloaded,null);
    }else{
      assert.equal(v.status,"verified");
      assert.ok(entry.sample&&entry.sample.expectedTitle&&entry.sample.expectedCategory&&entry.sample.variantEvidence);
      assert.ok(date(v.verifiedAt)&&v.productResponse&&v.photo);
      assert.equal(v.productResponse.http,200);
      assert.ok(typeof v.verifiedAt==="string"&&v.verifiedAt>=entry.sample.observedOn&&v.verifiedAt<=entry.reviewedOn,entry.id+" verification chronology");
      assert.ok(validSource(v.productResponse.sourceUrl,retailer.pages));
      assert.ok(verifiedProductIdentity(entry.sample,v.productResponse,productLinkRelation),entry.id+" exact expected import identity");
      assert.equal(v.photo.correctVariant,true);
      assert.ok(["standalone_front","standalone_other","model_only_no_standalone_available"].includes(v.photo.view));
      assert.ok(Number.isInteger(v.photo.decodedWidth)&&Number.isInteger(v.photo.decodedHeight));
      assert.ok(Math.min(v.photo.decodedWidth,v.photo.decodedHeight)>=600&&Math.max(v.photo.decodedWidth,v.photo.decodedHeight)>=1000);
      assert.equal(v.savedAndReloaded,true);
    }
  }
});

test("live-pass identity cannot substitute another colour, product, market, title or undocumented expected output",()=>{
  const url="https://www.zalando.be/oxford-shirt-dark-blue-qs122d0j2-k11.html";
  const expected={url,expectedCategory:"Shirts",expectedImportName:"Oxford shirt",expectedVariant:"QS122D0J2-K11"};
  const observed={sourceUrl:url,name:"Oxford shirt",category:"Shirts",variant:"QS122D0J2-K11",reviewReference:"synthetic"};
  assert.equal(verifiedProductIdentity(expected,observed,productLinkRelation),true);
  assert.equal(verifiedProductIdentity(expected,{...observed,sourceUrl:url.replace("oxford-shirt-dark-blue","new-slug"),name:" OXFORD  shirt "},productLinkRelation),true);
  const french=url.replace("www.zalando.be","fr.zalando.be");
  assert.equal(verifiedProductIdentity(expected,{...observed,sourceUrl:french},productLinkRelation),true);
  for(const patch of [{sourceUrl:url.replace("-k11","-a11")},{sourceUrl:french.replace("-k11","-a11")},{sourceUrl:url.replace("www.zalando.be","www.zalando.fr")},{sourceUrl:url.replace("www.zalando.be","www.zalando.nl")},{name:"Red shirt"},{variant:"QS122D0J2-A11"},{category:"Polo shirts"},{reviewReference:"  "}])assert.equal(verifiedProductIdentity(expected,{...observed,...patch},productLinkRelation),false);
  for(const patch of [{expectedImportName:undefined},{expectedVariant:undefined},{expectedVariant:" "}])assert.equal(verifiedProductIdentity({...expected,...patch},observed,productLinkRelation),false);
});


test("QA evidence retains a documented Pull&Bear selected-colour URL without treating it as a live pass",()=>{
  const sample="https://www.pullandbear.com/es/en/faux-fur-hooded-jacket-l07720332?cS=716&pelement=775847000";
  assert.equal(validSource(sample,retailers.pullbear.pages),true);
  assert.equal(validSource(sample+"&cS=700",retailers.pullbear.pages),false);
  assert.equal(validSource(sample+"&cs=716",retailers.pullbear.pages),false);
  assert.equal(validSource(sample+"&token=private",retailers.pullbear.pages),false);
  assert.equal(validSource("https://www.pullandbear.com/be/nl/heren-n6228?cS=716",retailers.pullbear.pages),false);
});

test("release candidates have a latest complete diagnostic or current verified evidence",()=>{
  for(const id of ACTIVE_IMPORT_RETAILER_IDS){
    const row=ledger.retailers.find(r=>r.id===id);
    assert.ok(row?.sample,id+" missing source");
    assert.ok(row.verification.status==="verified"||row.historical.at(-1)?.diagnosticStatus==="complete",id+" no completed diagnostic");
  }
});
