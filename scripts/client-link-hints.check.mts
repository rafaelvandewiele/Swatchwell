import {test} from 'node:test';
import assert from 'node:assert/strict';
import {suggestProductFromLink} from '../packages/shared/src/product-link-hints.ts';
import {isActiveImportUrl} from '../packages/shared/src/retailer-release.ts';
import {sameProductSourceUrl} from '../packages/shared/src/product-source.ts';

// Documented product-link examples from the existing client regression files.
// This is the real shared suggestion function, not a live importer or a claim
// that any product is currently available. All tests are network-free.
const rows=[
 ['https://www.sezane.com/eu-en/product/erine-shirt/ecru','Shirts','Sezane','#F2EBDD'],
 ['https://www.sezane.com/eu-en/product/max-shirt/blue-stripes','Shirts','Sezane',undefined],
 ['https://www.sezane.com/eu-en/product/octobre-editions/linen-charlie-shirt/navy','Shirts','Octobre Editions','#172D50'],
 ['https://www.otrium.be/product/regular-fit-cotton-shirt-blue','Shirts',undefined,'#416A9B'],
 ['https://www.otrium.be/product/custom-fit-wallstreet-shirt-in-2','Shirts',undefined,undefined],
 ['https://shop.clubbrugge.be/products/river-woods-hemd-refined-wit','Shirts','River Woods','#FFFFFF'],
 ['https://shop.clubbrugge.be/products/river-woods-hemd-wit','Shirts','River Woods','#FFFFFF'],
 ['https://be.weekendmaxmara.com/p-we5946036206006-wkdmultie-dark-grey','T-shirts','Weekend Max Mara',undefined],
 ['https://be.weekendmaxmara.com/p-we5116026306001-wkilegume-optical-white','Shirts','Weekend Max Mara',undefined],
 ['https://be.weekendmaxmara.com/p-we5116056106025-wkdonore-green','Shirts','Weekend Max Mara','#477653'],
 ['https://www.massimodutti.com/be/-l00773172?pelement=63150453','T-shirts','Massimo Dutti',undefined],
 ['https://www.massimodutti.com/be/-l01902299?pelement=61729332','Shirts','Massimo Dutti',undefined],
 ['https://www.massimodutti.com/be/-l01965276','Shirts','Massimo Dutti',undefined],
 ['https://www.weekday.com/en-eu/p/men/t-shirts-and-tops/long-sleeve/great-boxy-long-sleeve-t-shirt-white-navy-stripes-1256964016/','T-shirts',undefined,undefined],
 ['https://www.weekday.com/en-eu/p/men/basics/t-shirts/great-boxy-long-sleeve-t-shirt-black-1256964002/','T-shirts',undefined,undefined],
 ['https://www.weekday.com/en-eu/p/men/shirts/short-sleeve/charlie-short-sleeve-shirt-white-003/','Shirts',undefined,undefined],
 ['https://www.weekday.com/en-eu/p/women/shirts-and-blouses/shirts/fitted-buttoned-shirt-white-1334411001/','Shirts',undefined,undefined],
 ['https://be.ecco.com/product/ecco-soft-7/430003/61623','Shoes','ECCO',undefined],
 ['https://www.aboutyou.be/p/we-fashion/overhemd-31804808','Shirts',undefined,undefined],
 ['https://www.birkenstock.com/be-nl/arizona-eva/arizona-eva-eva-0-eva-u_3716.html','Shoes','Birkenstock',undefined],
 ['https://www.lacoste.com/be/nl/lacoste/heren/kleding/polos/short-sleeves/L1212-00-59X.html','Polo shirts','Lacoste',undefined],
 ['https://www.newbalance.be/fr/pd/574/U574V2-51505.html?dwvar_U574V2-51505_style=U574BGR','Shoes','New Balance',undefined],
 ['https://www.fredperry.com/eu/men/the-fred-perry-shirt/m3600-m3600-73c.html','Polo shirts','Fred Perry',undefined],
 ['https://www.g-star.com/nl_be/shop/heren/overhemden/d25196-c436-h528','Shirts','G-STAR',undefined],
 ['https://www.olymp.com/be_nl/Comfort-Fit/Lichtblauw/p/11802410','Shirts','OLYMP',undefined],
 ['https://www.jdsports.be/product/brown-adidas-originals-samba-og/19731663_jdsportsbe/','Shoes',undefined,undefined],
 ['https://www.snipes.com/nl-be/p/adidas-originals-samba-og-bruin-103439','Shoes',undefined,undefined],
 ['https://www.torfs.be/nl/heren/schoenen/sneakers/lage-sneakers/nike-air-max-witte-sneakers/372919.html','Shoes',undefined,undefined],
 ['https://www.arket.com/en-nl/children/staples/tshirts/product/crew-neckt-shirt-lightblue-0630665125/','T-shirts','ARKET',undefined],
 ['https://www.ralphlauren.be/en/custom-fit-striped-oxford-shirt-3616856125179.html','Shirts','Ralph Lauren',undefined],
 ['https://www.debijenkorf.be/d/river-woods-polo-met-stretch-4593029728-459302973000000','Polo shirts','River Woods',undefined],
 ['https://www.debijenkorf.be/d/ralph-lauren-custom-fit-overhemd-van-linnen-6774035238-677403553700000','Shirts','Ralph Lauren',undefined],
 ['https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html','Sweaters','Charles Tyrwhitt','#687348'],
 ['https://no-excess.com/products/sedoc-travel-shirt-dark-brown','Shirts','No Excess','#4D372A'],
 ['https://www.brooklyn.be/nl/twelve-ounce-lichtblauw-the-oxford-hemd-blauw-201887186-1264','Shirts',undefined,'#416A9B'],
] as const;
for(const [i,[url,category,brand,color]] of rows.entries())test('client suggestion: '+url,()=>{
 const raw=url+(url.includes('?')?'&':'?')+'utm_source=fixture&fbclid=fixture';
 const result=suggestProductFromLink(raw);
 assert.ok(result);
 assert.equal(result.sourceUrl,url);assert.equal(result.category,category);assert.equal(result.brand,brand);assert.equal(result.color,color);
 assert.ok(result.name.length>0&&result.name.length<=70);
 assert.ok(!Object.hasOwn(result,'image')&&!Object.hasOwn(result,'imageUrls'));
 assert.equal(isActiveImportUrl(url),i>=32);
 const spoof=new URL(url);spoof.hostname+='.example.org';
 assert.equal(suggestProductFromLink(spoof.href),null);
});
test('Weekday explicitly striped variant supplies a pattern, not a single guessed colour',()=>{
 const result=suggestProductFromLink(rows[13][0]);
 assert.equal(result?.pattern,'striped');assert.equal(result?.color,undefined);
 assert.equal(suggestProductFromLink(rows[14][0])?.pattern,undefined);
 assert.equal(suggestProductFromLink(rows[13][0]+'?variant=42'),null);
});
test('a separate selected colour path can prove stripes even if the product name is neutral',()=>{
 const url=rows[1][0];
 const result=suggestProductFromLink(url+'?utm_source=fixture');
 assert.equal(result?.pattern,'striped');assert.equal(result?.color,undefined);
 assert.equal(suggestProductFromLink(rows[0][0])?.pattern,undefined);
 assert.equal(sameProductSourceUrl(url,url.replace('blue-stripes','ecru')),false);
});
test('conflicting pattern text or additional selectors must not guess a selected pattern',()=>{
 const url=rows[1][0];
 assert.equal(suggestProductFromLink(url.replace('max-shirt','checked-shirt'))?.pattern,undefined);
 for(const query of ['?variant=42','?color=red','?token=secret','?color=blue&color=red']){
  const result=suggestProductFromLink(url+query);assert.equal(result?.pattern,undefined);assert.equal(result?.color,undefined);
 }
});
test('other established pattern evidence is retained without asserting photo access',()=>{
 assert.equal(suggestProductFromLink(rows[9][0])?.pattern,'striped');
 assert.equal(suggestProductFromLink(rows[29][0])?.pattern,'striped');
 assert.equal(suggestProductFromLink('https://www.scotchandsoda.com/fr-fr/products/cotton-seersucker-check-relaxed-shirt-185088-270-eggnog-check')?.pattern,'checked');
 assert.equal(isActiveImportUrl(rows[9][0]),false);
});
