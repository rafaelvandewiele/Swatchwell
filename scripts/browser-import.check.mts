import { strict as assert } from "node:assert";
import { test, afterEach } from "node:test";
import { readOpenedProduct, copyOpenedPhoto } from "../tools/private-import-extension/capture.js";
const page="https://www.zalando.be/fixture-shirt-qs122d0j2-k11.html";
const photo="https://img01.ztat.net/article/spp-media-p1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg?imwidth=1600";
const small=photo.replace("1600","300");
const original=new Map<string,PropertyDescriptor|undefined>();
function stub(key:string,value:unknown){if(!original.has(key))original.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});}
afterEach(()=>{for(const [key,descriptor] of original){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}original.clear();});
class NodeFixture {
  tagName:string; attrs:Record<string,string>;
  constructor(tagName:string,attrs:Record<string,string>={}){this.tagName=tagName;this.attrs=attrs;}
  getAttribute(key:string){return this.attrs[key]??null;}
  setAttribute(key:string,value:string){this.attrs[key]=value;}
  get outerHTML(){return '<'+this.tagName+' '+Object.entries(this.attrs).map(([k,v])=>k+'="'+v.replace(/&/g,"&amp;").replace(/"/g,"&quot;")+'"').join(' ')+'>';}
}
class ImageFixture extends NodeFixture {
  currentSrc=small;
  constructor(){super("img",{src:photo,alt:"Product only, front view","data-image-type":"packshot"});}
}
function environment(canonical:string[]= [page],restriction:Record<string,string>|null=null){
  const win:{top?:unknown}={};win.top=win;stub("window",win);stub("location",new URL(page));stub("HTMLImageElement",ImageFixture);
  stub("document",{createElement:(tag:string)=>new NodeFixture(tag),querySelectorAll:(selector:string)=>{
    if(selector==="link[rel]")return [...canonical.map(href=>new NodeFixture("link",{rel:"canonical",href})),new NodeFixture("link",{rel:"stylesheet",href:"/style.css"})];
    if(selector.startsWith('meta[name="robots"'))return restriction?[new NodeFixture("meta",restriction)]:[];
    if(selector.startsWith("meta[property]"))return [new NodeFixture("meta",{property:"og:url",content:page})];
    if(selector.startsWith("img"))return [new ImageFixture()];
    return [];
  }});
}
test("browser capture preserves every canonical declaration and both published image renditions",()=>{
  const conflict=page.replace("k11.html","k12.html");environment([page,conflict]);
  const result=readOpenedProduct(page);assert.ok(result&&!result.blocked);
  assert.ok(result.html.includes('href="'+page+'"'));assert.ok(result.html.includes('href="'+conflict+'"'));
  assert.ok(!result.html.includes("style.css"));
  assert.ok(result.html.includes('src="'+photo+'"'));assert.ok(result.html.includes('src="'+small+'"'));
  assert.deepEqual(result.observed,[photo,small]);
  assert.equal((result.html.match(/data-image-type="packshot"/g)??[]).length,2);
});
test("browser capture fails closed if canonical declarations exceed the bounded snapshot",()=>{
  environment(Array.from({length:17},()=>page));assert.equal(readOpenedProduct(page),null);
  environment([""]);assert.equal(readOpenedProduct(page),null);
  environment(["x".repeat(2049)]);assert.equal(readOpenedProduct(page),null);
});
test("browser metadata and photo copy respect case-insensitive page restriction signals without a request",async()=>{
  let calls=0;stub("fetch",async()=>{calls++;throw Error("unexpected fetch");});
  for(const restriction of [{name:"ROBOTS",content:"noimageindex"},{name:"GOOGLEBOT",content:"NOIMAGEAI"},{name:"TDM-Reservation",content:"1"}]){
    environment([page],restriction);assert.deepEqual(readOpenedProduct(page),{blocked:true});assert.equal(await copyOpenedPhoto(page,photo),null);
  }
  assert.equal(calls,0);
});
test("browser copy requests only the explicitly selected published file without credentials or redirects",async()=>{
  environment();let calls=0;stub("fetch",async(url:string,init:RequestInit)=>{
    calls++;assert.equal(url,photo);assert.equal(init.credentials,"omit");assert.equal(init.redirect,"error");assert.equal(init.mode,"cors");
    const response=new Response(new Uint8Array([1,2,3]),{headers:{"content-type":"image/jpeg"}});Object.defineProperty(response,"url",{value:photo});return response;
  });
  assert.equal(await copyOpenedPhoto(page,photo.replace("1600","1800")),null);assert.equal(calls,0);
  assert.deepEqual(await copyOpenedPhoto(page,photo),{contentType:"image/jpeg",base64:"AQID"});assert.equal(calls,1);
});
