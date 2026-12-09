import {test} from "node:test";
import assert from "node:assert/strict";
import {zalandoCategoryHint as client} from "../packages/shared/src/zalando-category.ts";
import {zalandoCategoryHint as edge} from "../supabase/functions/import-wardrobe-product/zalando-category.ts";

test("Zalando: category labels are not confused with the brand",()=>{
  const cases=[
    ["Polo Ralph Lauren Pet - dark blue","Accessories"],
    ["polo-ralph-lauren-pet-dark-blue","Accessories"],
    ["Polo Ralph Lauren CLASSIC FIT EMBROIDERED MESH POLO SHIRT - Poloshirt - dark blue","Polo shirts"],
    ["Polo Ralph Lauren CUSTOM SLIM FIT SOFT COTTON POLO SHIRT - Longsleeve - dark blue","T-shirts"],
    ["Polo Ralph Lauren Sweater - green","Sweaters"],
    ["U.S. Polo Assn. UMHUGO - Sweater - dark sapphire","Sweaters"],
    ["adidas-originals-samba-sneakers-laag","Shoes"],
    ["adidas Originals SAMBA - Baskets basses - white","Shoes"],
    ["QS REGULAR FIT STEHKRAGEN AUS OXFORD - Overhemd - tiefblau","Shirts"],
    ["Pier One - Chemise - dark blue","Shirts"],
    ["Polo shirt","Polo shirts"],
    ["T-shirt","T-shirts"],
    ["Kleding > Heren > Overhemden","Shirts"],
    ["Polo Ralph Lauren","undefined"],
    ["Polo","Polo shirts"],
    ["Polo Ralph Lauren Polo - dark blue","Polo shirts"],
    ["polo-ralph-lauren-polo-bleu-marine","Polo shirts"],
    ["Casquette - bleu marine","Accessories"],
    ["Sokken - wit","Accessories"],
  ] as const;
  for(const [name,category] of cases){
    const expected=category==="undefined"?undefined:category;
    assert.equal(client(name),expected,name);
    assert.equal(edge(name),expected,name);
  }
});

test("Zalando: sportswear category labels on web, mobile and Edge",()=>{
  for(const [name,category] of [
    ["adidas Originals Trainingsvest - black","Outerwear"],
    ["adidas-originals-trainingsvest-black-white","Outerwear"],
    ["adidas-originals-trainingsvest-off-white","Outerwear"],
    ["adidas Originals Track Jacket","Outerwear"],
    ["Veste de survetement","Outerwear"],
    ["Trainingsjack - zwart","Outerwear"],
    ["Trainingsbroek - zwart","Trousers"],
    ["Sportbroeken","Trousers"],
    ["adidas trainingsvest collection T-shirt - white","T-shirts"],
  ] as const){
    assert.equal(client(name),category,name);
    assert.equal(edge(name),category,name);
  }
});

test("Zalando: published River Woods and Pull&Bear category terms",()=>{
  for(const [name,category] of [
    ["River Woods PANTOFFELS - Pantoffels - blauw","Shoes"],
    ["River Woods PANTOFFELS - Instappers - kaki","Shoes"],
    ["River Woods Muiltjes - cognac","Shoes"],
    ["River Woods Clogs - beige","Shoes"],
    ["River Woods LAARZEN - Veterboots - bruin","Shoes"],
    ["River Woods INSTAPPERS - Bootschoenen - jeansblauw","Shoes"],
    ["River Woods INSTAPPERS - Mocassins - beige","Shoes"],
    ["pullandbear-contrast-collar-spijkerjas-light-blue-denim","Outerwear"],
    ["PULL&BEAR - Bomberjacks - brown","Outerwear"],
    ["Tussenjassen","Outerwear"],
    ["River Woods - Pantoufles - bleu","Shoes"],
    ["Polo Ralph Lauren","undefined"],
  ] as const){
    const expected=category==="undefined"?undefined:category;
    assert.equal(client(name),expected,name);
    assert.equal(edge(name),expected,name);
  }
});

test("Zalando: explicit English Outerwear metadata on client and Edge",()=>{
  for(const hint of [client,edge]){
    assert.equal(hint("Outerwear"),"Outerwear");
    assert.equal(hint("Clothing > Outerwear"),"Outerwear");
    assert.equal(hint("Outerweariness"),undefined);
  }
});
