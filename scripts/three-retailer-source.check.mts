import {test} from "node:test";
import assert from "node:assert/strict";
import {suggestProductFromLink} from "../packages/shared/src/product-link-hints.ts";
import {normalizeProductSourceUrl, normalizePrivateImportRequestUrl as clientRequest, sameProductSourceUrl, matchesImportedProductRequest} from "../packages/shared/src/product-source.ts";
import {productSourceUrl, normalizePrivateImportRequestUrl as edgeRequest, productLinkRelation, consistentProductLinkRelation, zalandoStructuredRelation, hasMeaningfulProductVariant} from "../supabase/functions/import-wardrobe-product/product-evidence.ts";
import {inferCategory} from "../supabase/functions/import-wardrobe-product/product-category.ts";
import {isKnownRetailerNavigation as clientNavigation} from "../packages/shared/src/retailer-navigation.ts";
import {isKnownRetailerNavigation as edgeNavigation} from "../supabase/functions/import-wardrobe-product/retailer-navigation.ts";

// Documented external syntax example, not a confirmed live import.
const pullbear = "https://www.pullandbear.com/es/en/faux-fur-hooded-jacket-l07720332?cS=716&pelement=775847000";
const zalando = "https://www.zalando.be/qs-regular-fit-stehkragen-aus-oxford-overhemd-tiefblau-qs122d0j2-k11.html";

test("Pull&Bear actual client and Edge normalizers preserve the same selected product",()=>{
  for(const normalize of [normalizeProductSourceUrl,productSourceUrl,clientRequest,edgeRequest]){
    assert.equal(normalize(pullbear+"&utm_source=fixture"),pullbear);
    for(const suffix of ["&cS=700","&cs=716","&pelement=2","&color=red"])assert.equal(normalize(pullbear+suffix),null,suffix);
  }
  for(const normalize of [clientRequest,edgeRequest])assert.equal(normalize(pullbear+"&token=private"),null);
  const other=pullbear.replace("cS=716","cS=700");
  assert.equal(sameProductSourceUrl(pullbear,other),false);
  assert.equal(hasMeaningfulProductVariant(new URL(pullbear)),true);
  assert.equal(productLinkRelation([pullbear],new URL(pullbear)),"exact");
  assert.equal(consistentProductLinkRelation([pullbear,other],new URL(pullbear)),"unrelated");
  assert.equal(suggestProductFromLink(pullbear)?.category,"Outerwear");
  assert.equal(suggestProductFromLink(pullbear)?.color,undefined);
  assert.equal(suggestProductFromLink(pullbear)?.sourceUrl,pullbear);
});

test("Zalando actual normalizers and structured identity keep article colour and size navigation separate",()=>{
  for(const size of ["42","42.5","XL"]){
    const request=zalando+"?size="+size+"&utm_source=fixture";
    assert.equal(clientRequest(request),zalando);
    assert.equal(edgeRequest(request),zalando);
    assert.equal(sameProductSourceUrl(request,zalando),true);
    assert.equal(zalandoStructuredRelation([zalando],"QS122D0J2-K11",new URL(request)),"exact");
    assert.equal(zalandoStructuredRelation([zalando],"QS122D0J2-A11",new URL(request)),"unrelated");
  }
  for(const normalize of [clientRequest,edgeRequest])assert.equal(normalize(zalando+"?size=42&size=44"),null);
  assert.equal(zalandoStructuredRelation([zalando.replace("-k11","-a11"),zalando],"QS122D0J2-K11",new URL(zalando)),"unrelated");
  assert.equal(suggestProductFromLink(zalando)?.category,"Shirts");
});

test("known River Woods and Pull&Bear navigation is not a garment or a source of guessed product data",()=>{
  for(const url of ["https://www.riverwoods.net/","https://riverwoods.net/?utm_source=fixture","https://www.pullandbear.com/be/nl/heren/kleding/overhemden-n6313","https://www.pullandbear.com/null"]){
    assert.equal(clientNavigation(url),true,url);assert.equal(edgeNavigation(url),true,url);
    assert.equal(suggestProductFromLink(url),null,url);
  }
  assert.equal(clientNavigation(pullbear),false);assert.equal(edgeNavigation(pullbear),false);
});

test("published Dutch jacket terms remain Outerwear in direct product metadata and Pull&Bear link hints",()=>{
  // Synthetic product URLs exercise wording only, not store availability.
  for(const [name,slug] of [
    ["Bomberjack met rits","bomberjack-met-rits"],
    ["Spijkerjas met contrastkraag","spijkerjas-met-contrastkraag"],
    ["Tussenjas met capuchon","tussenjas-met-capuchon"],
    ["Regenjas met zakken","regenjas-met-zakken"],
  ]){
    assert.equal(inferCategory(name),"Outerwear",name);
    const url="https://www.pullandbear.com/be/nl/"+slug+"-l01234567?cS=716";
    const result=suggestProductFromLink(url);
    assert.equal(result?.category,"Outerwear",url);
    assert.equal(result?.sourceUrl,url);assert.equal(result?.color,undefined);
    assert.equal(result?.pattern,undefined);assert.equal("image" in (result??{}),false);
  }
  for(const name of ["Bomberjackaccessoires","Spijkerjasreparatie","Regenjaszak"])assert.equal(inferCategory(name),undefined,name);
});

test("published River Woods footwear terms are recognized consistently by direct metadata and Zalando link suggestions",()=>{
  // Product-type examples from the documented assortment; no live claim.
  for(const name of ["Pantoffels","Sloffen","Instappers","Muiltjes","Veterboots","Bootschoenen","Mocassins","Pantoufles","Chaussons"]){
    assert.equal(inferCategory("River Woods "+name),"Shoes",name);
    const url="https://www.zalando.be/river-woods-"+name.toLowerCase()+"-blauw-r4611d00r-k11.html";
    assert.equal(suggestProductFromLink(url)?.category,"Shoes",name);
  }
  assert.equal(inferCategory("Instapperskast"),undefined);
});

test('Pull&Bear colorId URLs preserve the selected colour across actual request, source and identity modules',()=>{
  const root='https://www.pullandbear.com/gb/high-neck-jumper-l03558305';
  const selected=root+'?pelement=677318356&colorId=070';
  for(const normalize of [normalizeProductSourceUrl,productSourceUrl,clientRequest,edgeRequest]){
    assert.equal(normalize(selected+'&utm_source=fixture'),selected);
    assert.equal(normalize(root+'?colorId=070'),root+'?colorId=070');
    for(const bad of ['&cS=070','&cS=418','&ColorId=070','&colorId=070','&variant=3'])assert.equal(normalize(selected+bad),null,bad);
    for(const bad of ['?colorId=blue','?colorId=70','?colorid=070'])assert.equal(normalize(root+bad),null,bad);
  }
  assert.equal(hasMeaningfulProductVariant(new URL(selected)),true);
  assert.equal(sameProductSourceUrl(selected,selected.replace('070','418')),false);
  assert.equal(productLinkRelation([selected],new URL(selected)),'exact');
  assert.equal(productLinkRelation([selected.replace('070','418')],new URL(selected)),'path');
  // Without evidence of equivalence, do not alias different selector names.
  assert.equal(productLinkRelation([selected.replace('colorId=','cS=')],new URL(selected)),'path');
  assert.equal(suggestProductFromLink(selected)?.category,'Sweaters');
  assert.equal(suggestProductFromLink(selected)?.color,undefined);
  assert.equal(suggestProductFromLink(selected)?.sourceUrl,selected);
  assert.equal(clientRequest('https://www.stradivarius.com/be/popeline-blouse-met-plooien-l02230536?colorId=003&pelement=513011626'),'https://www.stradivarius.com/be/popeline-blouse-met-plooien-l02230536?colorId=003&pelement=513011626');
});

test('Pull&Bear slug aliases require the same storefront, article, explicit colour and element selectors',()=>{
  const selected='https://www.pullandbear.com/gb/high-neck-jumper-l03558305?pelement=677318356&colorId=070';
  const renamed='https://pullandbear.com/gb/knitted-high-neck-jumper-l03558305/?colorId=070&pelement=677318356';
  assert.equal(productLinkRelation([renamed],new URL(selected)),'exact');
  assert.equal(sameProductSourceUrl(selected,renamed),true);
  assert.equal(clientRequest(selected),selected);
  assert.equal(edgeRequest(selected),selected);
  assert.equal(productSourceUrl(selected),selected);
  assert.equal(normalizeProductSourceUrl(selected),selected);
  for(const other of [
    renamed.replace('colorId=070','colorId=418'),
    renamed.replace('677318356','677318357'),
    renamed.replace('colorId=','cS='),
    renamed.replace('03558305','03558306'),
    renamed.replace('/gb/','/be/nl/'),
    renamed.replace('/gb/','/gb/en/'),
    renamed.replace('pullandbear.com','pullandbear.com.example.org'),
    renamed+'&colorId=070',
    renamed+'&cS=070',
  ]){
    assert.notEqual(productLinkRelation([other],new URL(selected)),'exact',other);
    assert.equal(sameProductSourceUrl(selected,other),false,other);
  }
  assert.notEqual(productLinkRelation([renamed+'&token=fixture'],new URL(selected)),'exact');
  assert.equal(edgeRequest(renamed+'&token=fixture'),null);
  // The article number by itself may be reused across seasons. Do not
  // alias renamed paths without both documented opaque selectors.
  for(const selectors of ['', '?colorId=070', '?pelement=677318356']){
    const a=selected.split('?')[0]+selectors,b=renamed.split('?')[0]+selectors;
    assert.notEqual(productLinkRelation([b],new URL(a)),'exact',selectors);
    assert.equal(sameProductSourceUrl(a,b),false,selectors);
  }
});

test('Zalando Belgian Dutch and French product URLs compare as the same exact article without rewriting requests',()=>{
  const nl='https://www.zalando.be/pullandbear-jas-brown-puc22t12z-o11.html';
  const fr='https://fr.zalando.be/pullandbear-veste-mi-saison-brown-puc22t12z-o11.html';
  const shirtFr='https://fr.zalando.be/qs-regular-fit-stehkragen-aus-oxford-chemise-tiefblau-qs122d0j2-k11.html';
  for(const [a,b] of [[nl,fr],[fr,nl],[zalando,shirtFr+'?size=3XL']]){
    assert.equal(productLinkRelation([b],new URL(a)),'exact',b);
    assert.equal(sameProductSourceUrl(a,b),true,b);
  }
  assert.equal(consistentProductLinkRelation([nl,fr],new URL(fr)),'exact');
  assert.equal(zalandoStructuredRelation([nl,fr],'PUC22T12Z-O11',new URL(fr)),'exact');
  assert.equal(zalandoStructuredRelation([nl,fr],'PUC22T12Z-O12',new URL(fr)),'unrelated');
  for(const normalize of [clientRequest,edgeRequest,normalizeProductSourceUrl,productSourceUrl]){
    assert.equal(normalize(fr+'?size=XL&utm_source=fixture'),fr);
    assert.equal(normalize(shirtFr+'?size=3XL'),shirtFr);
    assert.equal(normalize(nl),nl);
  }
  for(const other of [fr.replace('o11','o12'),fr.replace('puc22t12z','puc22t12a'),fr.replace('fr.zalando.be','www.zalando.fr'),fr.replace('fr.zalando.be','www.zalando.nl'),fr.replace('fr.zalando.be','fr.zalando.be.example.org'),fr+'?variant=other',fr+'?size=XL&size=L']){
    assert.notEqual(productLinkRelation([other],new URL(nl)),'exact',other);
  }
  for(const other of [fr.replace('o11','o12'),fr.replace('fr.zalando.be','www.zalando.fr'),fr.replace('fr.zalando.be','www.zalando.nl'),fr.replace('fr.zalando.be','fr.zalando.be.example.org'),fr+'?variant=other'])assert.equal(sameProductSourceUrl(nl,other),false,other);
  assert.notEqual(productLinkRelation([fr+'?token=private'],new URL(nl)),'exact');
  assert.equal(edgeRequest(fr+'?token=private'),null);
  assert.equal(clientRequest(fr+'?size=XL&size=L'),null);
  assert.equal(productLinkRelation(['https://fr.zalando.be/heren'],new URL('https://www.zalando.be/heren')),'unrelated');
});


test('client response validation accepts canonical exact articles, not a different garment or selector',()=>{
  const nl='https://www.zalando.be/pullandbear-jas-brown-puc22t12z-o11.html';
  const fr='https://fr.zalando.be/pullandbear-veste-mi-saison-brown-puc22t12z-o11.html';
  const selected='https://www.pullandbear.com/gb/high-neck-jumper-l03558305?pelement=677318356&colorId=070';
  const renamed='https://pullandbear.com/gb/knitted-high-neck-jumper-l03558305/?colorId=070&pelement=677318356';
  const river='https://www.riverwoods.net/fixture-shirt?color=blue';
  for(const [request,sourceUrl] of [[nl+'?size=XL',fr],[selected,renamed],[river,river.replace('www.','')],[river,river]]){
    assert.equal(matchesImportedProductRequest(request,{sourceUrl}),true,sourceUrl);
  }
  for(const [request,sourceUrl] of [
    [nl,fr.replace('o11','o12')],[nl,fr.replace('fr.zalando.be','www.zalando.fr')],
    [selected,renamed.replace('070','418')],[selected,renamed.replace('677318356','677318357')],
    [selected,renamed.replace('colorId=','cS=')],[selected,renamed+'&unknown=other'],
    [selected,renamed+'&colorId=070'],[river,river.replace('blue','red')],[river,river.replace('fixture-shirt','other-shirt')],
    [nl,fr+'?token=private'],[nl,fr+'#variant'],[nl,fr.replace('https://','http://')],
    [nl,fr.replace('fr.zalando.be','fr.zalando.be.example.org')],
  ])assert.equal(matchesImportedProductRequest(request,{sourceUrl}),false,sourceUrl);
  for(const response of [null,undefined,{},[],{sourceUrl:42},{sourceUrl:''},{matchedSourceUrl:nl}])assert.equal(matchesImportedProductRequest(nl,response),false);
  assert.equal(matchesImportedProductRequest(nl+'?size=XL&size=L',{sourceUrl:fr}),false);
  // An independently matched listing is provenance only, never the main source identity.
  const asics='https://www.asics.com/be/nl-be/gel-1130/p/1203A609-115.html';
  const seller='https://www.notre-shop.com/products/gel-1130-sneaker-in-white-storm-cloud';
  assert.equal(matchesImportedProductRequest(asics,{sourceUrl:asics,matchedSourceUrl:seller}),true);
  assert.equal(matchesImportedProductRequest(asics,{sourceUrl:seller,matchedSourceUrl:asics}),false);
});
