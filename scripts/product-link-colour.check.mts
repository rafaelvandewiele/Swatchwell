import {test} from "node:test";
import assert from "node:assert/strict";
import {productLinkColour,productLinkSuffixColour} from "../packages/shared/src/product-link-colour.ts";

test("Zalando: single colour labels retain the complete shade",()=>{
  for(const [label,expected] of [
    ["adidas originals trainingsvest black","#171717"],
    ["adidas originals trainingsvest off white","#F2EBDD"],
    ["polo shirt dark blue","#172D50"],
    ["polo shirt light blue","#A9C9E9"],
    ["shirt wine red","#762C41"],
    ["shirt gebroken wit","#F2EBDD"],
    ["shirt white","#FFFFFF"],
    ["black watch",undefined],
    ["black",undefined],
    ["shirt multicolour",undefined],
  ] as const)assert.equal(productLinkSuffixColour(label,true),expected,label);
  assert.equal(productLinkColour("off-white"),"#F2EBDD");
  assert.equal(productLinkColour("black white"),undefined);
});

test("Zalando: composite colour suffix does not become a false single shade",()=>{
  for(const label of [
    "adidas originals trainingsvest black white",
    "track jacket black and white",
    "track jacket black off white",
    "shirt donkerblauw en wit",
    "shirt noir et blanc",
    "shirt dark blue light blue",
    "shirt burgundy white",
    "shirt schwarz weiss",
    "shoes black green white",
  ])assert.equal(productLinkSuffixColour(label,true),undefined,label);
  assert.equal(productLinkSuffixColour("shirt black white"),"#FFFFFF");
  assert.equal(productLinkSuffixColour("shirt olive green",true),"#687348");
});
