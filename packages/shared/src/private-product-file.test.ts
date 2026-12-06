import {describe,it,expect} from "vitest";
import {PRIVATE_PRODUCT_FORMAT,MAX_PRIVATE_PRODUCT_FILE_BYTES,parsePrivateProductFile} from "./index";
const product={name:"Blue Oxford Shirt",brand:"Example",category:"Shirts",colors:["#112233"],sourceUrl:"https://www.charlestyrwhitt.com/eu/shirt.html?utm_source=x",image:null};
const bundle=(value:unknown)=>JSON.stringify({format:PRIVATE_PRODUCT_FORMAT,product:value});
describe("private product transfer files",()=>{
  it("only imports normalized fields and removes tracking parameters",()=>{
    expect(parsePrivateProductFile(bundle({...product,cookies:"not retained",rawHtml:"not retained"}))).toEqual({...product,sourceUrl:"https://www.charlestyrwhitt.com/eu/shirt.html",pattern:undefined});
  });
  it("rejects malformed, oversized, unversioned, non-HTTPS and malformed photo data",()=>{
    for(const input of ["", "not json", " ".repeat(MAX_PRIVATE_PRODUCT_FILE_BYTES+1),JSON.stringify(product),bundle({...product,sourceUrl:"javascript:alert(1)"}),bundle({...product,image:{contentType:"image/svg+xml",base64:"AAAA"}}),bundle({...product,image:{contentType:"image/jpeg",base64:"not base64"}})])
      expect(parsePrivateProductFile(input)).toBeNull();
  });
});
