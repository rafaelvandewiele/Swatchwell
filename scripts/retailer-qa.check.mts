import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { retailers } from "../supabase/functions/import-wardrobe-product/retailers.ts";
import { IMPORT_RETAILER_NAMES } from "../packages/shared/src/retailer-directory.ts";
import { newBalanceStyleParameter, newBalanceProductRoute, newBalanceSelection } from "../supabase/functions/import-wardrobe-product/fashion-article.ts";

type QARecord={id:string;name:string;reviewedOn:string;sample:null|{url:string;evidence:string;observedOn:string;expectedTitle:string|null;expectedCategory:string|null;variantEvidence:string|null};historical:{date:string;diagnosticStatus:string;invalidSample?:string}[];verification:{status:string;reason:string|null;verifiedAt:string|null;productResponse:null|{http:number;name:string;category:string;variant:string;sourceUrl:string;reviewReference:string};photo:null|{decodedWidth:number;decodedHeight:number;view:string;correctVariant:boolean};savedAndReloaded:boolean|null}};
const ledger=JSON.parse(readFileSync(new URL("../docs/retailer-qa-state.json",import.meta.url),"utf8")) as {schemaVersion:number;retailers:QARecord[]};
const date=(v:unknown)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
function validSource(value:string,hosts:readonly string[]){
  const url=new URL(value);
  return url.protocol==="https:"&&hosts.includes(url.hostname)&&!url.username&&!url.password&&!url.port&&!url.hash&&url.pathname!=="/"&&
    !/%(?:2f|5c|00|2e)/i.test(url.pathname)&&(!newBalanceProductRoute(url)||!!newBalanceSelection(url)?.style)&&[...url.searchParams.keys()].every(key=>/^(?:color|colour|variant|colordisplaycode|sku|pelement|v1|swatch|cgid|number|dwvar_[a-z0-9]+_color)$/i.test(key)||newBalanceStyleParameter(url,key));
}
test("every supported retailer has exactly one dated QA record and no unproven live pass",()=>{
  assert.equal(ledger.schemaVersion,1);
  assert.deepEqual(ledger.retailers.map(r=>r.id).sort(),Object.keys(retailers).sort());
  assert.deepEqual(ledger.retailers.map(r=>r.name).sort(),[...IMPORT_RETAILER_NAMES].sort());
  const ids=new Set<string>();
  for(const entry of ledger.retailers){
    const retailer=retailers[entry.id];
    assert.ok(retailer&&!ids.has(entry.id),entry.id);
    ids.add(entry.id);
    assert.ok(date(entry.reviewedOn),entry.id);
    if(entry.sample){
      assert.ok(validSource(entry.sample.url,retailer.pages),entry.id+" sample URL");
      assert.ok(date(entry.sample.observedOn),entry.id+" sample date");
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
      assert.ok(v.productResponse.name&&v.productResponse.category===entry.sample.expectedCategory&&v.productResponse.variant&&v.productResponse.reviewReference);
      assert.ok(validSource(v.productResponse.sourceUrl,retailer.pages));
      assert.equal(v.photo.correctVariant,true);
      assert.ok(["standalone_front","standalone_other","model_only_no_standalone_available"].includes(v.photo.view));
      assert.ok(Number.isInteger(v.photo.decodedWidth)&&Number.isInteger(v.photo.decodedHeight));
      assert.ok(Math.min(v.photo.decodedWidth,v.photo.decodedHeight)>=600&&Math.max(v.photo.decodedWidth,v.photo.decodedHeight)>=1000);
      assert.equal(v.savedAndReloaded,true);
    }
  }
});
