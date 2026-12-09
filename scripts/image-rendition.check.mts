import {test} from 'node:test';
import assert from 'node:assert/strict';
import {imageFilename,imageIdentity,imageResolution,rejectedImageSizing,explicitFullSizeRendition} from '../supabase/functions/import-wardrobe-product/image-rendition.ts';
const base='https://www.brooklyn.be/asset.jpg';
const image=(query='')=>new URL(base+query);

test('only unique bounded numeric sizing is ignored for same-file evidence',()=>{
  const original=image('?view=blue');
  for(const query of ['?view=blue&width=800','?height=1800&view=blue&width=1200','?view=blue&sw=1200&sh=1800','?w=1200&h=1800&view=blue']){
    const u=image(query);assert.equal(imageIdentity(u),imageIdentity(original),query);assert.equal(explicitFullSizeRendition(u),true);
  }
  for(const query of ['?view=red&width=1200','?view=blue&width=1200&crop=center','?view=blue&width=auto','?view=blue&width=0','?view=blue&width=01200','?view=blue&width=13000'])assert.notEqual(imageIdentity(image(query)),imageIdentity(original),query);
  assert.equal(imageFilename(new URL('https://www.brooklyn.be/Front%20View.JPG')),'front view.jpg');
});
test('duplicate and competing dimension aliases cannot transfer labels or become a rendition',()=>{
  for(const query of ['?width=1200&width=1200','?width=1200&width=1800','?sw=1200&width=1800','?w=1200&sw=1200','?height=1200&h=1800','?sh=auto&height=1800']){
    const u=image(query);assert.notEqual(imageIdentity(u),imageIdentity(image()),query);
    assert.equal(rejectedImageSizing(u),true,query);assert.equal(explicitFullSizeRendition(u),false,query);assert.equal(imageResolution(u),0,query);
  }
});
test('known small dimensions and excessive requested sizes are rejected before byte download',()=>{
  for(const query of ['?width=599','?height=599','?width=800&height=800','?w=600&h=999','?sw=999&sh=999','?width=12001','?height=999999']){
    const u=image(query);assert.equal(rejectedImageSizing(u),true,query);assert.equal(explicitFullSizeRendition(u),false,query);
  }
  for(const query of ['?width=600','?width=800&height=1200','?w=1000&h=600','?sw=1800&sh=1200']){
    assert.equal(rejectedImageSizing(image(query)),false,query);assert.equal(explicitFullSizeRendition(image(query)),true,query);
  }
  assert.equal(imageResolution(image('?width=1200&height=1800')),1800);
  assert.equal(explicitFullSizeRendition(image('?width=auto')),false);
  assert.equal(explicitFullSizeRendition(image()),false);
});
