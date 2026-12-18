import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localShopPathHint} from './local-shop-paths.ts';
const hint=(url:string)=>{const u=new URL(url);return localShopPathHint(u.hostname,u.pathname);};
const samples=[
 ['https://www.sezane.com/eu-en/product/erine-shirt/ecru','erine-shirt','Sezane','ecru'],
 ['https://www.sezane.com/eu-en/product/max-shirt/blue-stripes','max-shirt','Sezane','blue stripes'],
 ['https://www.sezane.com/eu-en/product/octobre-editions/linen-charlie-shirt/navy','linen-charlie-shirt','Octobre Editions','navy'],
 ['https://www.otrium.be/product/regular-fit-cotton-shirt-blue','regular-fit-cotton-shirt-blue',undefined,undefined],
 ['https://www.otrium.be/product/custom-fit-wallstreet-shirt-in-2','custom-fit-wallstreet-shirt-in-2',undefined,undefined],
 ['https://shop.clubbrugge.be/products/river-woods-hemd-refined-wit','hemd-refined-wit','River Woods',undefined],
 ['https://shop.clubbrugge.be/products/river-woods-hemd-wit','hemd-wit','River Woods',undefined],
 ['https://be.weekendmaxmara.com/p-we5946036206006-wkdmultie-dark-grey','Stretch viscose jersey T-shirt','Weekend Max Mara','dark grey'],
 ['https://be.weekendmaxmara.com/p-we5116026306001-wkilegume-optical-white','Silk crepe de Chine shirt','Weekend Max Mara','optical white'],
 ['https://be.weekendmaxmara.com/p-we5116056106025-wkdonore-green','Striped poplin boxy shirt','Weekend Max Mara','green']
] as const;
for(const [url,slug,brand,colourLabel] of samples)test(url,()=>{
 const result=hint(url);assert.equal(result?.slug,slug);assert.equal(result?.brand,brand);assert.equal(result?.colourLabel,colourLabel);
 const u=new URL(url);u.hostname+='.example.org';assert.equal(hint(u.href),null);
});
test('Selected variants and the two Sezane brands stay separate',()=>{
 assert.equal(hint(samples[0][0])?.opaqueColour,true);
 assert.notEqual(hint(samples[1][0])?.colourLabel,hint(samples[1][0].replace('blue-stripes','striped-blue'))?.colourLabel);
 assert.equal(hint(samples[2][0])?.brand,'Octobre Editions');
 assert.equal(hint(samples[2][0].replace('octobre-editions/',''))?.brand,'Sezane');
});
test('Known product routes never match categories, checkout, lookbooks or unknown opaque articles',()=>{
 for(const url of ['https://www.sezane.com/eu-en/octobre-editions/collection/shirts','https://www.sezane.com/eu-en/product/shirts','https://www.sezane.com/eu-en/product/account/white','https://www.sezane.com/eu-en/product/gift-card-shirt/white','https://www.sezane.com/eu-en/product/erine%2fshirt/ecru','https://www.otrium.be/products/shirts','https://www.otrium.be/merken/river-woods/heren','https://www.otrium.be/product/shop-all','https://shop.clubbrugge.be/products/river-woods-gift-card','https://shop.clubbrugge.be/collections/river-woods','https://be.weekendmaxmara.com/system/product',samples[7][0].replace('006','007'),samples[7][0].replace('dark-grey','white'),samples[7][0].replace('be.weekend','nl.weekend')])assert.equal(hint(url),null,url);
});
