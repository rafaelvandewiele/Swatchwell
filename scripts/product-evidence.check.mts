import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zalandoArticleSku, zalandoStructuredRelation, productLinkRelation, selectStructuredProduct, productSourceUrl, hasMeaningfulProductVariant, normalizePrivateImportRequestUrl as serverNormalize } from '../supabase/functions/import-wardrobe-product/product-evidence.ts';
import { sameProductSourceUrl, normalizePrivateImportRequestUrl as clientNormalize } from '../packages/shared/src/product-source.ts';

test('canonical aliases and known tracking parameters do not change variant identity', () => {
  const page = new URL('https://www.example.com/shirt?color=blue&utm_source=test');
  assert.equal(productLinkRelation(['https://example.com/shirt/?color=blue&fbclid=1'], page), 'exact');
  assert.equal(productLinkRelation(['/shirt?color=red'], page), 'path');
  assert.equal(productLinkRelation(['/shirt'], page), 'path');
  assert.equal(productLinkRelation(['https://example.com.evil.example/shirt?color=blue'], page), 'unrelated');
  assert.equal(productLinkRelation(['https://user@example.com/shirt?color=blue'], page), 'unrelated');
  assert.equal(productLinkRelation(['https://example.com:444/shirt?color=blue'], page), 'unrelated');
  assert.equal(productLinkRelation(['/shirt?color=blue#red'], page), 'path');
  assert.equal(productLinkRelation([undefined, '#product'], page), 'unknown');
});
type Item = { url?: string; variants?: Item[]; name: string };
const red: Item = {url:'/shirt?color=red',name:'red'};
const blue: Item = {url:'/shirt?color=blue',name:'blue'};
const group: Item = {url:'/shirt',name:'group',variants:[red,blue]};
const related: Item = {url:'/jacket',name:'unrelated'};
function select(direct: Item[], groups: Item[], url: string) {
  const page = new URL('https://example.com'+url);
  return selectStructuredProduct(direct, groups, item => item.variants ?? [], item => productLinkRelation([item.url],page));
}
test('the exact variant wins over unrelated standalone product data', () => {
  const result = select([related],[group],'/shirt?color=blue');
  assert.equal(result.product,blue);
  assert.equal(result.group,group);
  assert.equal(result.matchedVariant,true);
});
test('an unresolved group remains ambiguous instead of picking a default child', () => {
  const result = select([],[group],'/shirt?color=green');
  assert.equal(result.product,group);
  assert.equal(result.ambiguous,true);
  const duplicate: Item={...blue,name:'blue duplicate'};
  const duplicated: Item={...group,variants:[blue,duplicate]};
  assert.equal(select([],[duplicated],'/shirt?color=blue').product,duplicated);
  assert.equal(select([],[duplicated],'/shirt?color=blue').ambiguous,true);
});
test('unrelated products and multiple standalone listing items are rejected', () => {
  assert.equal(select([related],[],'/shirt').product,undefined);
  assert.equal(select([{name:'one'},{name:'two'}],[],'/shirt').product,undefined);
  const exact: Item={url:'/shirt',name:'shirt'};
  assert.equal(select([exact],[{url:'/jacket',name:'other group'}],'/shirt').group,undefined);
});
test('source links retain variants without leaking extra query values', () => {
  assert.equal(productSourceUrl('https://www.example.com/shirt?variant=42&dwvar_A1_color=BLUE&utm_source=x&token=private#item'),'https://www.example.com/shirt?variant=42&dwvar_A1_color=BLUE');
  assert.equal(productSourceUrl('https://user:pass@example.com/shirt'),null);
  assert.equal(productSourceUrl('http://example.com/shirt'),null);
  assert.equal(productSourceUrl('javascript:alert(1)'),null);
});

test("Mayerline same-colour canonical evidence agrees between server and clients",()=>{
  const bare="https://www.mayerline.be/nl-be/shop-op-categorie/onze-collectie/blouses/blouse-met-strik/006168WTM.html";
  const good=bare+"?dwvar_006168_color=WTM";
  for(const url of [bare,good,good+"&utm_source=test",bare+"?dwvar_006168WTM_color=wtm"]){
    assert.equal(productLinkRelation([bare],new URL(url)),"exact");
    assert.equal(sameProductSourceUrl(bare,url),true);
    assert.equal(hasMeaningfulProductVariant(new URL(url)),false);
    assert.equal(clientNormalize(url),serverNormalize(url));
  }
  for(const url of [bare+"?dwvar_006168_color=BLD",good+"&dwvar_006168_color=WTM",good+"&variant=123",bare+"?dwvar_006169_color=WTM",
    bare.replace("006168WTM","006168BLD"),bare.replace("006168WTM.html","006168WTM42.html")]){
    assert.notEqual(productLinkRelation([bare],new URL(url)),"exact");
    assert.equal(sameProductSourceUrl(bare,url),false);
    assert.equal(clientNormalize(url),serverNormalize(url));
  }
  assert.equal(productLinkRelation([bare.replace("mayerline.be","example.org")],new URL(good)),"unrelated");
});

test("Zalando: numeric size does not change the colour-specific article identity",()=>{
  const page="https://www.zalando.be/qs-regular-fit-stehkragen-aus-oxford-overhemd-tiefblau-qs122d0j2-k11.html";
  const selected=page+"?size=42";
  assert.equal(zalandoArticleSku(new URL(selected)),"QS122D0J2-K11");
  for(const href of [selected,selected+"&utm_source=test",page+"?size=40"]){
    assert.equal(serverNormalize(href),page);
    assert.equal(clientNormalize(href),page);
    assert.equal(productLinkRelation([page],new URL(href)),"exact");
    assert.equal(sameProductSourceUrl(page,href),true);
  }
  for(const href of [page+"?size=0",page+"?size=42&size=40",page+"?size=42.25",page+"?size=0042",page+"?size=42&Size=43",page+"?size=42&token=secret","https://www.zalando.be/heren/?size=42","https://www.zalando.be.example.org/qs-regular-fit-stehkragen-aus-oxford-overhemd-tiefblau-qs122d0j2-k11.html?size=42","https://www.brooklyn.be/qs-regular-fit-stehkragen-aus-oxford-overhemd-tiefblau-qs122d0j2-k11.html?size=42"]){
    assert.equal(serverNormalize(href),null);
    assert.equal(clientNormalize(href),null);
  }
  const other=page.replace("-k11.html","-a11.html");
  assert.equal(productLinkRelation([other],new URL(selected)),"unrelated");
  assert.equal(sameProductSourceUrl(page,other),false);
  assert.equal(productLinkRelation([page],new URL(selected+"&color=red")),"path");
  assert.equal(serverNormalize(selected+"&color=red"),page+"?color=red");
  assert.equal(clientNormalize(selected+"&color=red"),page+"?color=red");
  assert.equal(zalandoArticleSku(new URL("https://www.zalando.be/heren/")),null);
  assert.equal(zalandoArticleSku(new URL(page.replace("www.zalando.be","www.zalando.be.example.org"))),null);
  assert.equal(zalandoStructuredRelation([],"QS122D0J2-K11",new URL(selected)),"exact");
  assert.equal(zalandoStructuredRelation([page],undefined,new URL(selected)),"exact");
  assert.equal(zalandoStructuredRelation([page],"merchant-123",new URL(selected)),"exact");
  assert.equal(zalandoStructuredRelation([page],"QS122D0J2-A11",new URL(selected)),"unrelated");
  assert.equal(zalandoStructuredRelation([other],"QS122D0J2-K11",new URL(selected)),"unrelated");
  assert.equal(zalandoStructuredRelation([],undefined,new URL(selected)),"unrelated");
  assert.equal(zalandoStructuredRelation([],"QS122D0J2-K11",new URL(selected+"&color=red")),"unrelated");
  assert.equal(zalandoStructuredRelation([page],undefined,new URL(selected+"&color=red")),"unrelated");
  assert.equal(zalandoStructuredRelation([page],undefined,new URL(page.replace("zalando.be","zalando.nl"))),"unrelated");
});

test("Zalando: exact French Belgian storefront and observed letter-size links",()=>{
  const dark="https://fr.zalando.be/pier-one-chemise-dark-blue-pi922da31-k12.html";
  const light="https://fr.zalando.be/pier-one-chemise-light-blue-pi922da31-k11.html";
  const selected=dark+"?size=S";
  for(const href of [selected,dark+"?size=L",dark+"?size=M",dark+"?size=XL",light+"?size=3XL"]){
    const base=href.split("?")[0];
    assert.equal(serverNormalize(href),base);
    assert.equal(clientNormalize(href),base);
    assert.equal(productLinkRelation([base],new URL(href)),"exact");
    assert.equal(sameProductSourceUrl(base,href),true);
  }
  assert.equal(zalandoArticleSku(new URL(selected)),"PI922DA31-K12");
  assert.equal(productLinkRelation([light],new URL(selected)),"unrelated");
  const dutch=dark.replace("fr.zalando.be","www.zalando.be");
  assert.equal(productLinkRelation([dutch],new URL(selected)),"exact");
  assert.equal(sameProductSourceUrl(dutch,selected),true);
  assert.equal(productLinkRelation([dutch.replace("-k12.html","-k11.html")],new URL(selected)),"unrelated");
  assert.equal(productLinkRelation([dark.replace("fr.zalando.be","www.zalando.fr")],new URL(selected)),"unrelated");
  for(const href of [dark+"?size=blue",dark+"?size=S&size=L",dark+"?size=XYZ",dark+"?size=S&token=secret",dark.replace("fr.zalando.be","fr.zalando.be.evil.example")+"?size=S"]){
    assert.equal(serverNormalize(href),null);
    assert.equal(clientNormalize(href),null);
  }
});


test("Zalando: conflicting structured product and offer links cannot override each other",()=>{
  const page="https://www.zalando.be/qs-regular-fit-stehkragen-aus-oxford-overhemd-tiefblau-qs122d0j2-k11.html";
  const other=page.replace("-k11.html","-a11.html");
  const url=new URL(page+"?size=42");
  assert.equal(zalandoStructuredRelation([page+"?size=40",page+"?size=42",undefined,"#product"],"QS122D0J2-K11",url),"exact");
  for(const links of [[page,other],[other,page],[page,page+"?color=red"],[page,page.replace("zalando.be","example.org")],[page,"https://user@www.zalando.be/"],[page,page+"?size=42&size=40"]]){
    assert.equal(zalandoStructuredRelation(links,"QS122D0J2-K11",url),"unrelated");
  }
  assert.equal(zalandoStructuredRelation([undefined,"#product"],"QS122D0J2-K11",url),"exact");
});

test("Zalando: published half shoe sizes preserve the exact article",()=>{
  const page="https://www.zalando.be/adidas-originals-samba-sneakers-laag-ad115o03m-a11.html";
  for(const size of ["45.5","42.5","40","35.5"]){
    const selected=page+"?size="+size;
    assert.equal(serverNormalize(selected),page);
    assert.equal(clientNormalize(selected),page);
    assert.equal(productLinkRelation([page],new URL(selected)),"exact");
  }
  for(const size of ["0.5","045.5","45.25","45.50","45,5","45.5&size=46","45.5&Size=46","45.5&token=secret"]){
    assert.equal(serverNormalize(page+"?size="+size),null);
    assert.equal(clientNormalize(page+"?size="+size),null);
  }
  assert.equal(productLinkRelation([page.replace("-a11.html","-q11.html")],new URL(page+"?size=45.5")),"unrelated");
  assert.equal(serverNormalize("https://example.com/adidas-originals-samba-sneakers-laag-ad115o03m-a11.html?size=45.5"),null);
});

test("Zalando: changed descriptive slug retains identity only for the exact colour article and storefront",()=>{
  const old="https://www.zalando.be/previous-description-qs122d0j2-k11.html";
  const current="https://zalando.be/oxford-shirt-dark-blue-QS122D0J2-K11.html";
  assert.equal(productLinkRelation([current],new URL(old+"?size=42")),"exact");
  assert.equal(zalandoStructuredRelation([current],"QS122D0J2-K11",new URL(old)),"exact");
  assert.equal(sameProductSourceUrl(old,current),true);
  const french=current.replace("zalando.be","fr.zalando.be");
  assert.equal(productLinkRelation([french],new URL(old)),"exact");
  assert.equal(sameProductSourceUrl(old,french),true);
  for(const other of [current.replace("-K11","-A11"),french.replace("-K11","-A11"),current.replace("zalando.be","zalando.fr"),current.replace("zalando.be","zalando.nl"),current.replace("zalando.be","zalando.be.example.org"),current.replace("/oxford","/heren/oxford")]){
    assert.equal(productLinkRelation([other],new URL(old)),"unrelated");
    assert.equal(sameProductSourceUrl(old,other),false);
  }
  assert.equal(productLinkRelation([current+"?color=red"],new URL(old)),"path");
  assert.equal(sameProductSourceUrl(old,current+"?color=red"),false);
});

test("Lacoste exact colour selector is equivalent to the observed colour-suffixed product URL",()=>{
  const base="https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/short-sleeves/L1212-00";
  const canonical=base+"-59X.html",selected=base+".html?color=59X&size=7";
  assert.equal(productLinkRelation([canonical],new URL(selected)),"exact");
  assert.equal(sameProductSourceUrl(canonical,selected),true);
  assert.equal(serverNormalize(selected),base+".html?color=59X");
  assert.equal(clientNormalize(selected),serverNormalize(selected));
  for(const wrong of [base+"-DPD.html",base+".html",base+".html?color=DPD",canonical.replace("/be/nl/","/be/fr/")]){
    assert.notEqual(productLinkRelation([wrong],new URL(selected)),"exact");
    assert.equal(sameProductSourceUrl(canonical,wrong),false);
  }
  for(const suffix of ["?color=DPD","?color=59X&color=59X","?size=7&size=8","?variant=42","?color=59X&unknown=1"]){
    assert.equal(serverNormalize(canonical+suffix),null);
    assert.equal(clientNormalize(canonical+suffix),null);
  }
});

test("COS and Levi's: exact colour article aliases remain within their published storefront",()=>{
  const cos="https://www.cos.com/en-eu-e/men/menswear/shirts/cottonshirts/product/cotton-oxford-shirt-white-1307720014";
  const levis="https://www.levi.com/BE/nl_BE/kleding/heren/jeans/501-levis-original-jeans/p/005010165";
  const short="https://www.levi.com/BE/nl_BE/p/005010165";
  for(const [a,b] of [[cos,cos.replace("cottonshirts/product/cotton-oxford-shirt-white","formalshirts/product/oxford-shirt-white")],[levis,short]]){
    assert.equal(productLinkRelation([b],new URL(a)),"exact");
    assert.equal(sameProductSourceUrl(a,b),true);
    assert.equal(productLinkRelation([b+"?color=black"],new URL(a)),"path");
    assert.equal(sameProductSourceUrl(a,b+"?color=black"),false);
  }
  for(const [a,b] of [[cos,cos.replace("1307720014","1307720012")],[cos,cos.replace("en-eu-e","en-eu")],[cos,cos.replace("/men/","/account/")],[levis,short.replace("005010165","005013504")],[levis,short.replace("nl_BE","fr_BE")],[levis,short.replace("/p/","/c/")],[levis,short.replace("levi.com","levi.com.example.org")]]){
    assert.equal(productLinkRelation([b],new URL(a)),"unrelated");
    assert.equal(sameProductSourceUrl(a,b),false);
  }
});

test("Diesel keeps the full wash and colour code within the Belgian locale",()=>{
  const page="https://be.diesel.com/en/slim/slim-jeans-2019-d-strukt-0adbl-blue/A035580ADBL01.html";
  const alias=page.replace("slim/slim-jeans-2019-d-strukt-0adbl-blue","jeans/2019-d-strukt");
  assert.equal(productLinkRelation([alias],new URL(page)),"exact");
  assert.equal(sameProductSourceUrl(page,alias),true);
  for(const other of [alias.replace("0ADBL","0HDBK"),alias.replace("ADBL01","ADBL02"),alias.replace("/en/","/fr/"),alias.replace("/jeans/","/account/"),alias.replace("be.diesel.com","nl.diesel.com")]){
    assert.equal(productLinkRelation([other],new URL(page)),"unrelated");assert.equal(sameProductSourceUrl(page,other),false);
  }
});
test("New Balance retains only the selected style of the exact Belgian 574 parent",()=>{
  const parent="https://www.newbalance.be/fr/pd/574/U574V2-51505.html",selector="dwvar_U574V2-51505_style",selected=parent+"?"+selector+"=U574BGR";
  for(const normalizer of [clientNormalize,serverNormalize,productSourceUrl]){
    assert.equal(normalizer(selected+"&utm_source=test"),selected);
    for(const bad of [selected+"&"+selector+"=U574SPB",selected.replace("51505_style","51158_style"),selected.replace("U574BGR","ML574EPA"),selected+"&color=red",selected.replace("_style","_STYLE")])assert.equal(normalizer(bad),null,bad);
  }
  assert.equal(hasMeaningfulProductVariant(new URL(selected)),true);
  assert.equal(sameProductSourceUrl(selected,parent),false);
  assert.equal(sameProductSourceUrl(selected,selected.replace("U574BGR","U574SPB")),false);
  assert.equal(productLinkRelation([parent],new URL(selected)),"path");
  assert.equal(productLinkRelation([selected+"&utm_source=example"],new URL(selected)),"exact");
  const direct="https://www.newbalance.be/fr/pd/574/U574BSC-D-085.html";
  assert.equal(serverNormalize(direct),direct);assert.equal(clientNormalize(direct),direct);
  assert.equal(sameProductSourceUrl(direct,direct.replace("085","090")),false);
  assert.equal(serverNormalize(direct+"?"+selector+"=U574BGR"),null);
  assert.equal(serverNormalize(selected.replace("newbalance.be","example.com")),null);
});

test("Torfs: same six-digit colour article across documented size and category routes",()=>{
  const base="https://www.torfs.be/nl/heren/schoenen/lage-schoenen/origin-beige-sneakers/369768.html";
  const selected=base.replace("369768.html","36976809.html");
  const alias="https://www.torfs.be/nl/merken/exclusief-bij-torfs/origin-beige-sneakers/369768.html?cgid=Exclusiefbijtorfs";
  for(const other of [base,selected.replace("09.html","12.html"),alias]){
    assert.equal(productLinkRelation([other],new URL(selected)),"exact");assert.equal(sameProductSourceUrl(selected,other),true);
  }
  assert.equal(serverNormalize(alias),alias.split("?")[0]);assert.equal(clientNormalize(alias),serverNormalize(alias));
  for(const other of [base.replace("369768","369927"),base.replace("/nl/","/fr/"),base.replace("/heren/","/search/"),base.replace("torfs.be","torfs.be.example.org")]){
    assert.equal(productLinkRelation([other],new URL(selected)),"unrelated");assert.equal(sameProductSourceUrl(selected,other),false);
  }
  assert.equal(productLinkRelation([alias+"&color=red"],new URL(selected)),"path");
  for(const bad of [base+"?cgid=private%2Fvalue",alias+"&cgid=other","https://www.torfs.be/nl/heren/?cgid=Exclusiefbijtorfs"]){assert.equal(serverNormalize(bad),null);assert.equal(clientNormalize(bad),null);}
});
test("Carhartt and Fred Perry: only exact full article codes within the same storefront",()=>{
  const c="https://www.carhartt.com/en-eu/p/dearborn-relaxed-pocket-t-shirt/103296-DOVSREG";
  const f="https://www.fredperry.com/eu/men/the-fred-perry-shirt/m3600-m3600-73c.html";
  for(const [a,b] of [[c,c.replace("dearborn-relaxed-pocket-t-shirt/","")],[f,f.replace("men/the-fred-perry-shirt/","")]]){
    assert.equal(productLinkRelation([b],new URL(a)),"exact");assert.equal(sameProductSourceUrl(a,b),true);
    assert.equal(productLinkRelation([b+"?color=red"],new URL(a)),"path");
  }
  for(const [a,b] of [[c,c.replace("DOVSREG","DOVMREG")],[c,c.replace("DOVSREG","NVYSREG")],[c,c.replace("en-eu","en-us")],[f,f.replace("73c","350")],[f,f.replace("/eu/","/")],[f,f.replace("m3600-m3600","m3600-m6000")],[f,f.replace("/men/","/account/")]]){
    assert.equal(productLinkRelation([b],new URL(a)),"unrelated");assert.equal(sameProductSourceUrl(a,b),false);
  }
});

test("Lee and Wrangler strip scoped merchCategory, retain article and colour selectors",()=>{
  const source="https://eu.wrangler.com/be-nl/shop/jeans/heren-jeans-per-stijl/texas-regular-straight/texas-straight-high-stretch-jean-in-texas-sky-112386860.html";
  const tracked=source+"?merchCategory=c030200";
  for(const normalize of [serverNormalize,clientNormalize]){
    assert.equal(normalize(tracked),source);
    assert.equal(normalize(tracked+"&color=blue"),source+"?color=blue");
    assert.equal(normalize(tracked+"&merchCategory=slot"),null);
    assert.equal(normalize(source+"?merchCategory=private"),null);
  }
  assert.equal(productLinkRelation([source],new URL(tracked)),"exact");
  assert.equal(productLinkRelation([source.replace("112386860","112370854")],new URL(tracked)),"unrelated");
  assert.equal(sameProductSourceUrl(tracked,source),true);
  assert.equal(sameProductSourceUrl(source,source.replace("112386860","112370854")),false);
  assert.equal(sameProductSourceUrl(source+"?color=blue",source+"?color=black"),false);
});

test("Columbia: client/server exact style-bound colour and size-only navigation",()=>{
  const page="https://www.columbiasportswear.be/NLBE/p/inner-limits-iii-waterdichte-jas-voor-heren-2071215.html?dwvar_2071215_color=013",size=page+"&dwvar_2071215_size=M";
  for(const normalize of [serverNormalize,clientNormalize]){
    assert.equal(normalize(size),page);
    for(const bad of [page.replace("2071215_color","2189971_color"),page+"&color=red",page+"&dwvar_2071215_color=379",page+"&dwvar_2071215_size=unknown"])assert.equal(normalize(bad),null);
  }
  assert.equal(productLinkRelation([page],new URL(size)),"exact");
  assert.equal(productLinkRelation([page.replace("=013","=379")],new URL(page)),"path");
  assert.equal(sameProductSourceUrl(page,size),true);
  assert.equal(sameProductSourceUrl(page,page.replace("=013","=379")),false);
});
