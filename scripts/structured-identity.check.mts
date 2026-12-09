import {test} from "node:test";
import assert from "node:assert/strict";
import {consistentProductLinkRelation,compatibleParentRelation,selectStructuredProduct} from "../supabase/functions/import-wardrobe-product/product-evidence.ts";
const base="https://www.example.org/products/shirt";
const page=new URL(base+"?color=blue");
const exact=page.href,wrong=base+"?color=red";
test("A matching product or offer URL cannot hide a contradictory explicit URL",()=>{
  assert.equal(consistentProductLinkRelation([exact,exact+"&utm_source=test",undefined,"#product"],page),"exact");
  assert.equal(consistentProductLinkRelation([undefined,"#product",""] ,page),"unknown");
  assert.equal(consistentProductLinkRelation([base],page),"path");
  assert.equal(consistentProductLinkRelation([wrong],page),"path");
  assert.equal(consistentProductLinkRelation([base+"#red"],page),"unrelated");
  assert.equal(consistentProductLinkRelation([wrong,exact],new URL(base)),"unrelated");
  assert.equal(consistentProductLinkRelation([wrong,wrong+"&utm_source=test"],new URL(base)),"path");
  for(const conflicting of [wrong,base,"/products/jacket",exact.replace("www.example.org","other.example.org"),exact+"#different",exact+"&color=red",exact.replace("https://","https://user@"),exact.replace("example.org","example.org:444")]){
    assert.equal(consistentProductLinkRelation([exact,conflicting],page),"unrelated",conflicting);
    assert.equal(consistentProductLinkRelation([conflicting,exact],page),"unrelated",conflicting);
  }
});
test("A bare parent can enrich an exact child; a conflicting or selected foreign parent cannot",()=>{
  for(const link of [base,base+"?utm_source=test"])assert.equal(compatibleParentRelation([link],page),"path");
  assert.equal(compatibleParentRelation([exact],page),"exact");
  assert.equal(compatibleParentRelation([undefined,"#group"],page),"unknown");
  for(const link of [wrong,base+"?token=private",base+"?variant=42",base+"#red","/products/jacket"])assert.equal(compatibleParentRelation([link],page),"unrelated",link);
});
type Item={name:string;links:unknown[];children?:Item[]};
const child:Item={name:"blue",links:[exact]};
const parent:Item={name:"parent",links:[base],children:[child]};
const foreign:Item={name:"unrelated",links:["/products/jacket"],children:[child]};
const otherColour:Item={name:"red parent",links:[wrong],children:[child]};
const select=(direct:Item[],groups:Item[],strict=false)=>selectStructuredProduct(direct,groups,i=>i.children??[],i=>{
  const relation=consistentProductLinkRelation(i.links,page);
  return strict&&relation!=="exact"?"unrelated":relation;
},g=>compatibleParentRelation(g.links,page));
test("Unique compatible parent selection does not depend on order or inherit unrelated fields",()=>{
  for(const strict of [false,true]){
    assert.equal(select([],[parent],strict).group,parent);
    for(const groups of [[parent,foreign],[foreign,parent],[parent,otherColour],[otherColour,parent]]){
      const r=select([],groups,strict);assert.equal(r.product,child);assert.equal(r.group,parent);assert.equal(r.matchedVariant,true);assert.equal(r.ambiguous,false);
    }
    for(const groups of [[foreign],[otherColour],[parent,{...parent,name:"another"}]]){
      const r=select([],groups,strict);assert.equal(r.product,child);assert.equal(r.group,undefined);assert.equal(r.matchedVariant,true);
    }
    assert.equal(select([],[parent,parent],strict).group,parent);
  }
});
test("Conflicting direct records do not become an exact match and duplicate exact children remain ambiguous",()=>{
  const inconsistent:Item={name:"contradictory",links:[exact,wrong]};
  assert.equal(select([inconsistent],[]).product,undefined);
  assert.equal(select([inconsistent,child],[]).product,child);
  const second:Item={...child,name:"duplicate"};
  const duplicateGroup:Item={...parent,children:[child,second]};
  const r=select([],[duplicateGroup]);assert.equal(r.ambiguous,true);assert.equal(r.product,duplicateGroup);
  assert.equal(select([],[parent,{...parent,children:[second]}]).ambiguous,true);
});
