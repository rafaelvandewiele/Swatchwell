import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isKnownRetailerNavigation as client} from '../packages/shared/src/retailer-navigation.ts';
import {isKnownRetailerNavigation as edge} from '../supabase/functions/import-wardrobe-product/retailer-navigation.ts';

const navigation = [
  'https://www.pullandbear.com/be/nl/heren-n6228',
  'https://www.pullandbear.com/be/nl/heren/nieuw-n6280',
  'https://www.pullandbear.com/be/nl/heren/kleding/overhemden-n6313',
  'https://www.pullandbear.com/be/nl/heren/kleding/best-sellers-n6312?celement=1030765438',
  'https://www.pullandbear.com/be/femme/vetements/tops-n6644',
  'https://www.pullandbear.com/be/en/man/clothing/t-shirts-n6323',
  'https://www.pullandbear.com/null',
  'https://pullandbear.com/null/',
  'https://www.pullandbear.com/',
  'https://riverwoods.net/',
  'https://www.riverwoods.net/?utm_source=fixture',
];

test('client and Edge reject observed catalogue routes, placeholders and homepages',()=>{
  for(const url of navigation) for(const classify of [client,edge]){
    assert.equal(classify(url),true,url);
    assert.equal(classify(new URL(url)),true,url);
  }
});
test('unknown garment routes, unrelated hosts and product-like suffixes are not classified as known navigation',()=>{
  for(const value of [
    'https://www.pullandbear.com/be/nl/fixture-shirt-l01234567',
    'https://www.pullandbear.com/be/nl/fixture-n6313-shirt',
    'https://www.pullandbear.com/product',
    'https://www.riverwoods.net/fixture-shirt',
    'https://www.other.example/be/nl/heren-n6228',
    'https://pullandbear.com.example.org/be/nl/heren-n6228',
    'https://riverwoods.net.example.org/',
    'https://www.pullandbear.com:444/null',
    'https://user@www.pullandbear.com/null',
    'http://www.pullandbear.com/null',
    '',null,undefined,123,{},
  ])for(const classify of [client,edge])assert.equal(classify(value),false,String(value));
});

test('all active storefront roots are known navigation, not product pages',()=>{
  const roots=['amiparis.com','arte-antwerp.com','bellerose.com','brooklyn.be','charlestyrwhitt.com','ctshirts.com','colorfulstandard.com','danjohn.com','e5.be','e5mode.be','no-excess.com','uniqlo.com'];
  for(const root of roots)for(const host of [root,'www.'+root])for(const classify of [client,edge]){
    const href='https://'+host+'/';
    assert.equal(classify(href),true,href);
    assert.equal(classify(new URL(href+'?utm_source=fixture')),true,href);
    assert.equal(classify(href+'products/shirt'),false,href);
    assert.equal(classify(href+'fixture'),false,href);
    assert.equal(classify('https://'+host+'.example.org/'),false);
    assert.equal(classify('https://user@'+host+'/'),false);
    assert.equal(classify('https://'+host+':444/'),false);
  }
});
