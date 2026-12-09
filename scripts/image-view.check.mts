import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyPhoto } from '../supabase/functions/import-wardrobe-product/image-view.ts';

const classify = (description: string) => classifyPhoto('photo.jpg', undefined, [description]);

test('explicit absence of a visible mannequin or models is standalone evidence', () => {
  for (const hint of ['front view without a visible mannequin', 'front view with no visible model', 'front view without models', 'front view without any visible mannequins']) {
    assert.deepEqual(classify(hint), { score: 230, onBody: false }, hint);
  }
  assert.equal(classifyPhoto('photo.jpg', undefined, ['front view without a visible mannequin', 'on model']).onBody, true);
});

test('explicit sole-only and underside views are excluded, not ordinary footwear names', () => {
  for (const file of ['outsole-view.jpg', 'sole-only.jpg', 'bottom-view.jpg']) {
    assert.equal(classifyPhoto(file, undefined, []).score, -100, file);
  }
  for (const hint of ['outsole view', 'sole-only', 'view of the sole', 'onderaanzicht', 'vue de la semelle']) {
    assert.equal(classify(hint).score, -100, hint);
  }
  for (const hint of ['leather boot with rubber sole', 'Open Collar Shirt', 'shirt with front pocket', 'sole leather boot']) {
    assert.ok(classify(hint).score >= 0, hint);
  }
});

test('standalone front wins over uncertain or on-model front and non-frontal views', () => {
  const front = classify('standalone front view');
  for (const hint of ['standalone side view', 'folded front view', 'front view', 'front view on model', 'ghost mannequin rear view']) {
    assert.ok(front.score > classify(hint).score, hint);
  }
  assert.equal(classifyPhoto('ABC123_04.jpg', 'ABC123', [], false, true).score, -100);
  assert.equal(classifyPhoto('ABC123_FULL_04.jpg', 'ABC123', [], false, true).score, 220);
  assert.equal(classify('front view on model').onBody, true);
});

test('explicit styling with another garment is not an isolated product photo', () => {
  const styled = [
    'Bruine jas, gecombineerd met lichtblauwe wijde jeans',
    'Bomberjack, gecombineerd met losse blauwe spijkerbroek',
    'Jas gestyled met een donkergrijze trui',
    'Jacket paired with light blue jeans',
    'Jacket styled with a white shirt',
  ];
  for (const hint of styled) {
    assert.equal(classify(hint).onBody, true, hint);
    assert.ok(classify('front view').score > classify(hint).score, hint);
    assert.equal(classifyPhoto('packshot.jpg', undefined, [hint]).onBody, true, hint);
  }
});

test('ordinary material combinations and explicitly negated styling remain eligible', () => {
  for (const hint of [
    'Jas gecombineerd met een zachte katoenen voering',
    'Jacket combined with a contrast collar',
    'Front view, not paired with jeans',
    'Productfoto, niet gecombineerd met een broek',
    'Leren jas met een rits aan de voorkant',
  ]) {
    assert.equal(classify(hint).onBody, false, hint);
    assert.ok(classify(hint).score >= 100, hint);
  }
});

test('French outfit captions identify layered or styled garments, not ordinary materials',()=>{
  // Synthetic short descriptions based on the published French/Belgian wording.
  for(const hint of ['Veste port\u00e9e sur un pull bleu', 'Veste associ\u00e9e \u00e0 un jean clair', 'Veste superpos\u00e9e \u00e0 une chemise marron', 'Blouson combin\u00e9 avec un pantalon']){
    assert.equal(classify(hint).onBody,true,hint);
    assert.ok(classify('vue de face').score>classify(hint).score,hint);
  }
  for(const hint of ['Veste associ\u00e9e \u00e0 un col en fourrure', 'Veste non port\u00e9e sur un pull', 'Veste non associ\u00e9e \u00e0 un jean', 'Veste avec doublure en coton'])assert.equal(classify(hint).onBody,false,hint);
  assert.ok(classify('produit isol\u00e9, vue de face').score>classify('produit isol\u00e9, pr\u00e9sent\u00e9 de profil').score);
  assert.ok(classify('photo.jpg vue de face').score>classify('photo.jpg pr\u00e9sent\u00e9e de profil').score);
});
