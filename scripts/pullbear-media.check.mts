import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pullbearPhotoConflicts} from '../supabase/functions/import-wardrobe-product/pullbear-media.ts';
const page=new URL('https://www.pullandbear.com/es/en/faux-fur-hooded-jacket-l07720332?cS=716&pelement=775847000');
const path='https://static.pullandbear.net/assets/public/eb3f/1ab4/3fc94fc39125/bbb3c0f46bde/';
const image=(folder:string,file=folder)=>new URL(path+folder+'/'+file+'.jpg?ts=1794557097166');
test('recognized published media shape cannot substitute a different article, colour or view',()=>{
  assert.equal(pullbearPhotoConflicts(image('07720332716-M'),page),false);
  for(const [folder,file] of [
    ['07720332700-M','07720332700-M'],
    ['07720333716-M','07720333716-M'],
    ['07720332716-M','07720332700-M'],
    ['07720332716-M','07720333716-M'],
    ['07720332716-M','07720332716-A8M'],
  ])assert.equal(pullbearPhotoConflicts(image(folder,file),page),true,folder+'/'+file);
});
test('unknown image conventions remain opaque and no colour is guessed without a selector',()=>{
  const bare=new URL(page.origin+page.pathname);
  assert.equal(pullbearPhotoConflicts(image('07720332700-M'),bare),false);
  assert.equal(pullbearPhotoConflicts(image('07720333716-M'),bare),true);
  assert.equal(pullbearPhotoConflicts(new URL('https://static.pullandbear.net/opaque.jpg'),page),false);
  assert.equal(pullbearPhotoConflicts(new URL('https://other.example/07720332700-M.jpg'),page),false);
  assert.equal(pullbearPhotoConflicts(image('07720332716-M'),new URL(page.href+'&cS=700')),true);
});

test('colorId-only and colorId/pelement URLs reject same-article wrong-colour photos',()=>{
  const root='https://www.pullandbear.com/gb/high-neck-jumper-l03558305';
  for(const suffix of ['?colorId=070','?pelement=677318356&colorId=070']){
    const selected=new URL(root+suffix);
    assert.equal(pullbearPhotoConflicts(image('03558305070-A8M'),selected),false);
    assert.equal(pullbearPhotoConflicts(image('03558305418-M'),selected),true);
    assert.equal(pullbearPhotoConflicts(image('03558305070-C','03558305418-C'),selected),true);
    assert.equal(pullbearPhotoConflicts(image('03558305070-C'),new URL(selected.href+'&cS=418')),true);
  }
});

test('known contradictory article or colour in either published media segment cannot be hidden by an opaque other segment',()=>{
  for(const [folder,file] of [
    ['07720332700-M','opaque'],
    ['07720333716-M','opaque'],
    ['opaque','07720332700-M'],
    ['opaque','07720333716-M'],
    ['%307720332700-M','opaque'],
    ['opaque','%307720332700-M'],
  ])assert.equal(pullbearPhotoConflicts(image(folder,file),page),true,folder+'/'+file);
  assert.equal(pullbearPhotoConflicts(image('07720332716-M','opaque'),page),false);
  assert.equal(pullbearPhotoConflicts(image('opaque','07720332716-M'),page),false);
  assert.equal(pullbearPhotoConflicts(image('opaque','opaque'),page),false);
});
