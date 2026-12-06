// Opt-in visual QA: only public retailer galleries from earlier live audits.
// No account tokens, production requests, writes or AI model. Pillow is audit-only.
// The contact sheet is a diagnostic aid, never automatic view classification.
import { spawnSync } from "node:child_process";
import { retailerUrl,parseShopifyProduct } from "../supabase/functions/import-wardrobe-product/product.ts";
import { getRetailerResponse,readBounded } from "../supabase/functions/import-wardrobe-product/fetch-product.ts";
import { inspectRasterImage } from "../supabase/functions/import-wardrobe-product/image-quality.ts";

type Photo={url:string;alt:string;rank?:number};
const shops=[
  ["noexcess-polo","https://no-excess.com/products/polo-pullover-kit","noexcess"],
  ["zeb-black-shirt","https://www.zeb.be/products/premium-by-jack-jones-hemden-lange-mouwen-zwart-12227385-black-slim-fit","zeb"],
  ["zeb-beige-shirt","https://www.zeb.be/products/premium-by-jack-jones-hemden-korte-mouwen-beige-12289361-cloud-dancer-ao","zeb"],
  ["scotchsoda","https://www.scotchandsoda.com/fr-fr/products/cotton-seersucker-check-relaxed-shirt-185088-270-eggnog-check"],
  ["noexcess","https://no-excess.com/products/sedoc-travel-shirt-dark-brown"],
  ["zeb","https://www.zeb.be/products/premium-by-jack-jones-hemden-korte-mouwen-blauw-12289361-navy-blazer-aop"],
  ["dstrezzed","https://www.dstrezzed.com/products/ben-polo"],
] as const;
const explicit:Record<string,Photo[]>={
  brooklyn:["1264_0001_e527","1264_0001_2a4c","1264_0002_23ae","1264_0003_2b99","1264_0004_0b05","1264_0005_b51b","1264_0006_f8fe","1264_0009_ec27"].map(file=>({url:"https://www.brooklyn.be/media/catalog/product/1/2/"+file+".jpg",alt:""})),
  pmelegend:[["1772554684",1],["1772554684",2],["1772554685",4],["1766737388",5],["1772554686",6],["1772554687",7],["1772554687",8],["1766737381",9]].map(([stamp,view])=>({url:"https://webcdn.justbrands.nl/imgproxy/_/w:900/plain/https://www.pme-legend.com/media/"+stamp+"/catalog/product/upload/PSI2606204-9140_"+view+".jpg",alt:""})),
};
const python=String.raw`
import sys,json,base64,io
from PIL import Image,ImageDraw,ImageOps
import warnings
warnings.simplefilter("error",Image.DecompressionBombWarning)
Image.MAX_IMAGE_PIXELS=32000000
items=json.load(sys.stdin)
n=len(items)
cols=min(4,n)
sheet=Image.new("RGB",(cols*184,((n+cols-1)//cols)*248),"white")
draw=ImageDraw.Draw(sheet)
for i,item in enumerate(items):
    x=(i%cols)*184
    y=(i//cols)*248
    try:
        im=Image.open(io.BytesIO(base64.b64decode(item["data"])),formats=["JPEG","PNG","WEBP"])
        im.thumbnail((180,220))
        im=ImageOps.exif_transpose(im).convert("RGB")
        sheet.paste(im,(x+(184-im.width)//2,y+(220-im.height)//2))
    except Exception:
        draw.text((x+10,y+70),"Decode failed",fill="black")
    draw.text((x+6,y+224),str(i+1)+("  rank "+str(item["rank"]) if item.get("rank") else ""),fill="black")
out=io.BytesIO()
sheet.save(out,"JPEG",quality=76,optimize=True)
print(base64.b64encode(out.getvalue()).decode())
`;
const check=spawnSync("python3",["-c","import PIL"],{encoding:"utf8",timeout:5000});
if(check.status!==0){console.info("VISUAL_AUDIT unavailable: Python Pillow decoder missing");process.exit(1);}
async function gallery(id:string,source:string):Promise<Photo[]>{
  const page=new URL(source);
  const endpoint=new URL(page.href+".js");
  const {response}=await getRetailerResponse(endpoint,id,false,AbortSignal.timeout(9000),fetch,"application/json");
  const type=response.headers.get("content-type")??"";
  if(!/^(?:application\/(?:json|javascript|x-javascript)|text\/(?:json|javascript))(?:;|$)/i.test(type)){
    await response.body?.cancel();return [];
  }
  const raw=JSON.parse(new TextDecoder().decode(await readBounded(response,1_500_000)));
  const parsed=parseShopifyProduct(raw,page);
  if(!parsed)return [];
  const photos=new Map<string,Photo>();
  const add=(value:unknown,alt:unknown)=>{
    if(typeof value!=="string")return;
    try{
      const url=retailerUrl(new URL(value,page).href,id,true)?.url;
      if(!url||!/\.(?:jpg|jpeg|png|webp)$/i.test(url.pathname))return;
      const key=url.origin+url.pathname;
      const old=photos.get(key);
      if(!old)photos.set(key,{url:url.href,alt:typeof alt==="string"?alt.slice(0,150):""});
      else if(!old.alt&&typeof alt==="string")old.alt=alt.slice(0,150);
    }catch{/* malformed URL */}
  };
  for(const candidate of parsed.imageUrls)add(candidate,"");
  if(Array.isArray(raw.images))for(const item of raw.images.slice(0,12))add(typeof item==="string"?item:item?.src,item?.alt);
  if(Array.isArray(raw.media))for(const item of raw.media.slice(0,16))if(item?.media_type==="image")add(item.src??item.preview_image?.src,item.alt??item.preview_image?.alt);
  return [...photos.values()].slice(0,8).map(photo=>{
    const url=new URL(photo.url);
    const rank=parsed.imageUrls.findIndex(value=>{const ranked=new URL(value);return ranked.origin===url.origin&&ranked.pathname===url.pathname;});
    return {...photo,rank:rank<0?undefined:rank+1};
  });
}
async function inspect(retailer:string,photos:Photo[],id=retailer){
  const results=await Promise.all(photos.slice(0,8).map(async photo=>{
    try{
      const {response,url}=await getRetailerResponse(new URL(photo.url),retailer,true,AbortSignal.timeout(8000),fetch);
      const bytes=await readBounded(response,2_000_000);
      const info=inspectRasterImage(bytes);
      if(!info)return null;
      return {file:url.pathname.split("/").pop(),alt:photo.alt,rank:photo.rank,data:Buffer.from(bytes).toString("base64"),width:info.width,height:info.height};
    }catch{return null;}
  }));
  const items=results.filter(item=>item!==null);
  if(!items.length){console.info("VISUAL_AUDIT "+JSON.stringify({id,status:"no_photos"}));return;}
  const sheet=spawnSync("python3",["-c",python],{input:JSON.stringify(items),encoding:"utf8",maxBuffer:1_000_000,timeout:15000});
  if(sheet.status!==0||!/^[a-zA-Z0-9+/=\r\n]+$/.test(sheet.stdout??"")){console.info("VISUAL_AUDIT "+JSON.stringify({id,status:"sheet_unavailable"}));return;}
  const encoded=sheet.stdout.trim();
  const chunks=encoded.match(/.{1,8000}/g)??[];
  console.info("VISUAL_AUDIT "+JSON.stringify({id,items:items.map(({data,...rest})=>rest),chunks:chunks.length}));
  for(const [index,chunk] of chunks.entries())console.info("VISUAL_SHEET "+JSON.stringify({id,index,chunk}));
}
const tasks=[...shops.map(entry=>{
    const [id,source]=entry;
    const retailer=entry.length===3?entry[2]:id;
    return {id,run:async()=>inspect(retailer,await gallery(retailer,source),id)};
  }),
  ...Object.entries(explicit).map(([id,photos])=>({id,run:()=>inspect(id,photos)}))];
// Bound concurrency and runtime. Failures are reported as unavailable, not
// interpreted as a successful visual audit.
for(let i=0;i<tasks.length;i+=2){
  await Promise.all(tasks.slice(i,i+2).map(async task=>{
    try{await task.run();}catch(error){console.info("VISUAL_AUDIT "+JSON.stringify({id:task.id,status:"unavailable",error:error instanceof Error?error.message:"unknown"}));}
  }));
}
