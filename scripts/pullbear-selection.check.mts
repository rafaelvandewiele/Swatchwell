import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as edge from '../supabase/functions/import-wardrobe-product/pullbear-selection.ts';
import * as client from '../packages/shared/src/pullbear-selection.ts';
const modules=[edge,client];
const example='https://www.pullandbear.com/es/en/faux-fur-hooded-jacket-l07720332';
const url=(suffix='')=>new URL(example+suffix);

test('recognize documented article route shapes without claiming live availability',()=>{
  for(const m of modules){
    assert.deepEqual(m.pullbearProductRoute(url('?cS=716&pelement=775847000')),{article:'07720332',slug:'faux-fur-hooded-jacket'});
    assert.deepEqual(m.pullbearProductRoute(new URL('https://www.pullandbear.com/gb/straight-wideleg-jeans-l03660308?cS=972&pelement=721441890')),{article:'03660308',slug:'straight-wideleg-jeans'});
    // Synthetic locale fixture, not a confirmed live Belgian product.
    assert.equal(m.pullbearProductRoute(new URL('https://www.pullandbear.com/be/nl/geruite-jas-l01234567'))?.article,'01234567');
    assert.equal(m.pullbearProductRoute(new URL('https://www.pullandbear.com/be/fr/veste-%C3%A9paisse-l01234567'))?.slug,'veste-épaisse');
  }
});
test('preserve valid opaque cS and pelement selectors, including leading-zero colour codes',()=>{
  for(const m of modules)for(const suffix of ['?cS=000','?cS=070&pelement=775847000','?pelement=775847000&cS=716&utm_source=fixture','?cS=716&fbclid=fixture']){
    assert.equal(m.pullbearInvalidSelection(url(suffix)),false,suffix);
    assert.equal(m.pullbearColourParameter(url(suffix),'cS'),true,suffix);
  }
  for(const m of modules){
    assert.equal(m.pullbearInvalidSelection(url('?pelement=775847000')),false);
    assert.equal(m.pullbearInvalidSelection(url()),false);
    assert.equal(m.pullbearColourParameter(url(),'cS'),false);
    assert.equal(m.pullbearColourParameter(url('?cS=716'),'cs'),false);
  }
});
test('reject malformed, duplicate, case-ambiguous and competing selectors',()=>{
  for(const m of modules)for(const suffix of ['?cS=','?cS=blue','?cS=71','?cS=0716','?cS=716&cS=716','?cS=716&cs=716','?CS=716','?cs=716','?cS=716&pelement=','?pelement=0','?pelement=abc','?pelement=1&pelement=2','?Pelement=123','?cS=716&color=red','?pelement=123&variant=456','?cS=716&dwvar_ab_color=red']){
    assert.equal(m.pullbearInvalidSelection(url(suffix)),true,suffix);
    assert.equal(m.pullbearColourParameter(url(suffix),'cS'),false,suffix);
  }
});
test('do not broaden selector support to category, placeholder, foreign or unsafe URLs',()=>{
  for(const m of modules){
    for(const value of ['https://www.pullandbear.com/be/nl/heren-n6228','https://www.pullandbear.com/null','https://www.pullandbear.com/be/nl/a%2fb-l01234567','https://www.pullandbear.com/be/nl/a%5cb-l01234567','https://www.pullandbear.com/be/nl/a%00b-l01234567','https://www.pullandbear.com/be/nl/a%ZZb-l01234567','https://www.pullandbear.com/be/nl/fixture-l1234567','https://www.pullandbear.com/be/nl/fixture-l123456789','https://www.pullandbear.com/be/nl/fixture-l01234567.html']){
      const page=new URL(value+'?cS=716');
      assert.equal(m.pullbearProductRoute(page),null,value);
      assert.equal(m.pullbearInvalidSelection(page),true,value);
      assert.equal(m.pullbearColourParameter(page,'cS'),false,value);
    }
    for(const value of ['https://pullandbear.com.example.org/be/nl/fixture-l01234567','https://www.pullandbear.com:444/be/nl/fixture-l01234567','https://user@www.pullandbear.com/be/nl/fixture-l01234567','http://www.pullandbear.com/be/nl/fixture-l01234567','https://other.example/be/nl/fixture-l01234567']){
      const page=new URL(value+'?cS=716');
      assert.equal(m.pullbearProductRoute(page),null,value);
      assert.equal(m.pullbearColourParameter(page,'cS'),false,value);
    }
  }
});

test('documented colorId selectors are validated with the same scope as cS',()=>{
  const root='https://www.pullandbear.com/gb/high-neck-jumper-l03558305';
  for(const m of modules){
    for(const suffix of ['?colorId=070','?pelement=677318356&colorId=070','?colorId=418&utm_source=fixture']){
      const page=new URL(root+suffix);
      assert.equal(m.pullbearInvalidSelection(page),false,suffix);
      assert.equal(m.pullbearColourParameter(page,'colorId'),true,suffix);
    }
    for(const suffix of ['?colorId=','?colorId=blue','?colorId=70','?colorId=0070','?colorId=070&colorId=418','?colorId=070&ColorId=070','?colorid=070','?ColorId=070','?cS=070&colorId=070','?cS=418&colorId=070','?colorId=070&pelement=0','?colorId=070&color=red']){
      const page=new URL(root+suffix);
      assert.equal(m.pullbearInvalidSelection(page),true,suffix);
      assert.equal(m.pullbearColourParameter(page,'colorId'),false,suffix);
    }
    assert.equal(m.pullbearInvalidSelection(new URL('https://www.pullandbear.com/be/nl/heren-n6228?colorId=070')),true);
    assert.equal(m.pullbearColourParameter(new URL('https://other.example/fixture-l03558305?colorId=070'),'colorId'),false);
  }
});
