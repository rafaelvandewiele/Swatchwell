import {test} from "node:test";
import assert from "node:assert/strict";
import {inferCategory} from "../supabase/functions/import-wardrobe-product/product-category.ts";

test("German compound shirt labels retain their garment category",()=>{
  for(const name of ["Modern Fit Businesshemd aus Oxford","Freizeithemd","Businesshemden","Oxfordhemd","Herrenhemd","Flanellhemd","Popelinehemd","Business-Hemd","Regular Fit Oxford Shirt","Print stretch overhemd","Chemise Oxford"])assert.equal(inferCategory(name),"Shirts",name);
  for(const name of ["Businesshemdtasche","Businesshemdpflege","Businessmode","Schmuck","Gutschein"])assert.equal(inferCategory(name),undefined,name);
});
test("Dutch sports jackets and shirt jackets are not ordinary shirts or knitwear",()=>{
  for(const name of ["Trainingsvest - zwart","Trainingsvesten","Trainingsjack","Overhemdjack van corduroy","Shacket","Overshirt"])assert.equal(inferCategory(name),"Outerwear",name);
  assert.equal(inferCategory("Trainingsbroek"),"Trousers");
  assert.equal(inferCategory("Sportbroek"),"Trousers");
  assert.equal(inferCategory("Gebreid vest"),"Sweaters");
});
test("Specific garment categories keep precedence and multilingual titles retain existing behaviour",()=>{
  for(const [name,category] of [["Polohemd","Polo shirts"],["Oxford polo shirt","Polo shirts"],["T-Shirt","T-shirts"],["Katoenen T-shirt","T-shirts"],["Hoodie","Sweaters"],["Skinny Jeans in Washout-Optik","Trousers"],["Lage sneakers MR530 wit","Shoes"],["Desert Boot","Shoes"],["Wollen sjaal","Accessories"],["Coton chemise","Shirts"]])assert.equal(inferCategory(name),category,name);
});
test("Explicit canonical wardrobe category labels are recognized",()=>{
  for(const category of ["Shirts","T-shirts","Polo shirts","Sweaters","Trousers","Outerwear","Shoes","Accessories"]){
    assert.equal(inferCategory(category),category);
  }
  assert.equal(inferCategory("Outerwear > Rain jackets"),"Outerwear");
  assert.equal(inferCategory("Outerweariness"),undefined);
});
