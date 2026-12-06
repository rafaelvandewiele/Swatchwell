// Suspended: live photo/metadata QA needs separately reviewed rights.
// A workflow label or environment flag is not an authorisation.
import { describe, expect, it } from "vitest";
import { retailers } from "./retailers";
import { parseProduct, parseShopifyProduct, retailerUrl } from "./product";
import { classifyPhoto } from "./image-view";
import { inspectRasterImage } from "./image-quality";
import { createHash } from "node:crypto";
import { fetchRetailerProduct, getRetailerResponse, readBounded, readBoundedPrefix } from "./fetch-product";

const direct: Record<string,string> = {
  "tyrwhitt": "https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html",
  "massimo": "https://www.massimodutti.com/nl/regular-fit-overhemd-met-fijne-strepenprint-l02107263?pelement=65420130",
  "suitsupply": "https://suitsupply.com/en-be/men/shirts/light-blue-striped-widespread-collar-shirt/H7002.html",
  "colorfulstandard": "https://colorfulstandard.com/products/organic-button-down-shirt-shirt-polar-blue-male",
  "ralph": "https://www.ralphlauren.be/en/classic-fit-striped-poplin-shirt-100111314.html",
  "uniqlo": "https://www.uniqlo.com/be/en/products/E486578-000/00?colorDisplayCode=65",
  "zara": "https://www.zara.com/be/nl/gestreept-overhemd-met-strik-p07079320.html",
  "hm": "https://www2.hm.com/nl_be/productpage.1269599002.html",
  "ami": "https://www.amiparis.com/en-be/products/blue-cotton-shirt-with-ami-de-coeur-hsh958co03074844",
  "carharttwip": "https://www.carhartt-wip.com/en-be/p/l-s-lucas-shirt-blue-bleached-1085",
  "bellerose": "https://bellerose.com/products/men-shirts-gollip-blue-fog",
  "e5": "https://www.e5.be/nl/matinique-blauw-hemd-regular-fit-30205626-8337249",
  "zeb": "https://www.zeb.be/products/premium-by-jack-jones-hemden-korte-mouwen-blauw-12289361-navy-blazer-aop",
  "zalando": "https://www.zalando.be/jack-and-jones-premium-hawaii-hemd-relaxed-fit-hawaii-hemd-overhemd-faded-denim-jam22d0gm-k11.html",
  "boggi": "https://www.boggi.com/it_IT/camicia-a-righe-in-cotone-slim-fit-BO25A0416.html?dwvar_BO25A0416_color=LTBL",
  "jackjones": "https://www.jackjones.com/nl-be/product/12293325_1256_1251302/regular-fit-button-down-kraag-overhemd",
  "brooklyn": "https://www.brooklyn.be/nl/twelve-ounce-lichtblauw-the-oxford-hemd-blauw-201887186-1264",
  "danjohn": "https://danjohn.com/it-it/products/camicia-misto-lino-coreana-a-righe-celeste",
  "pmelegend": "https://www.pme-legend.com/be/nl/overhemd-met-garment-dye-wassing-en-borstzak-obsidian-bruin-psi2606204-9140",
  "belbo":"https://www.bel-bo.be/nl/bruin-jeanshemd-met-strik-en-studs-1203133.html",
  "dstrezzed":"https://www.dstrezzed.com/products/ben-polo",
  "scotchsoda":"https://www.scotchandsoda.com/fr-fr/products/cotton-seersucker-check-relaxed-shirt-185088-270-eggnog-check",
  "armedangels":"https://www.armedangels.com/fr-fr/products/rib-knit-sweater-frosted-rose",
  "noexcess":"https://no-excess.com/products/sedoc-travel-shirt-dark-brown"
};
const listings: Record<string,string> = {
  "ami": "https://www.amiparis.com/collections/men-view-all",
  "carharttwip": "https://www.carhartt-wip.com/en-de/c/men-shirts",
  "bellerose": "https://bellerose.com/collections/men",
  "arte": "https://arte-antwerp.com/",
  "selected": "https://www.selected.com/de-de",
  "zeb": "https://www.zeb.be/",
  "jbc": "https://www.jbc.be/",
  "e5": "https://www.e5.be/",
  "torfs": "https://www.torfs.be/nl/home",
  "wefashion": "https://www.wefashion.com/be/nl/",
  "cks": "https://www.cks-fashion.com/nl-be/",
  "essentiel": "https://www.essentiel-antwerp.com/be",
  "scotchsoda": "https://scotchandsoda.com/",
  "lolaliza": "https://www.lolaliza.com/"
};

// Discover only a single product link published on an official storefront page.
// The strict path shapes are used for diagnostics, not to label a listing as a product.
function findProductLink(html: string, page: URL, retailer: string): string | undefined {
  const links = [...html.matchAll(/<a\b[^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)].slice(0, 3000);
  const candidates: string[] = [];
  for (const match of links) {
    try {
      const target = new URL((match[1] ?? match[2]).replace(/&amp;/g,"&"),page);
      if (!retailerUrl(target.href,retailer)) continue;
      if (!/\/(?:products?|pd|p)\/(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_-]{4,}(?:\.html)?\/?$/i.test(target.pathname) &&
          !/-(?:[a-z]{2}\d{2}[a-z]\d{4}|\d{7,12})(?:-\d{2,8})?(?:\.html)?\/?$/i.test(target.pathname)) continue;
      if (/\/(?:products?|p)\/(?:all|men|women|kids|new-in|sale|search|view-all)(?:\/|$)/i.test(target.pathname)) continue;
      if (/gift[-_]?cards?|cadeaubon|cadeaukaart|cupcake|chocolat|perfume|parfum/i.test(target.pathname)) continue;
      candidates.push(target.href);
    } catch { /* malformed link */ }
  }
  return candidates.find(url => /shirt|hemd|camicia|chemise|polo|sneaker|trui|sweater/i.test(url)) ?? candidates[0];
}

const subset=process.env.SWATCHWELL_RETAILER_IDS?.split(",").map(value=>value.trim()).filter(Boolean);
const entries = Object.entries(retailers).filter(([id])=>!subset?.length||subset.includes(id));
const hash=(bytes:Uint8Array)=>createHash("sha256").update(bytes).digest("hex");
function fileEvidence(value:string,retailer:string,page?:URL){
  const u=new URL(value);
  let name=u.pathname.split("/").pop()??"";
  try{name=decodeURIComponent(name);}catch{/* invalid encoding */}
  const sku=retailer==="tyrwhitt"?page?.pathname.match(/\/([a-z][a-z0-9]{3,15})\.html$/i)?.[1]:undefined;
  const uniqlo=retailer==="uniqlo"&&/goods_\d{2}_\d{5,}(?:_3x4)?\.(?:jpe?g|png|webp)$/i.test(name);
  const c=classifyPhoto(name,sku,[],uniqlo,retailer==="tyrwhitt"&&!!sku);
  // Filename evidence only, not a visual/pixel-level model detector.
  const label=c.score<0?"excluded":c.onBody?"model_label":c.score>=200?"standalone_label":c.score===130?"front_unverified":"unknown";
  return {host:u.hostname,file:name.slice(0,160),label,path:u.pathname.slice(0,500),width:u.searchParams.get("width")?.match(/^\d{1,5}$/)?.[0],queryKeys:[...u.searchParams.keys()].slice(0,12)};
}
function replay(response:Response,bytes:Uint8Array){
  const headers=new Headers(response.headers);
  headers.delete("content-encoding");
  headers.set("content-length",String(bytes.length));
  return new Response(bytes,{status:response.status,headers});
}
describe.skip("public retailer coverage diagnostics", () => {
  it.concurrent.each(entries)("%s", async (id, shop) => {
    let source = direct[id];
    let lastStatus: number | undefined;
    let ranked:string[]=[];
    const downloaded:{url:string;digest:string;bytes:number;size:ReturnType<typeof inspectRasterImage>}[]=[];
    const photoAttempts:{file:string;bytes?:number;size?:ReturnType<typeof inspectRasterImage>;error?:string;declaredLength?:string|null}[]=[];
    let discovery=false;
    const diagnosticFetch: typeof fetch = async (input, init) => {
      const response = await fetch(input,init);
      const type = response.headers.get("content-type") ?? "";
      if (!type.startsWith("image/")) lastStatus = response.status;
      if (retailerUrl(String(input),id,true) && init?.headers && new Headers(init.headers).get("accept")?.startsWith("image/")) {
        console.info("COVERAGE_IMAGE",JSON.stringify({id,host:new URL(String(input)).hostname,http:response.status,mime:type,bytes:response.headers.get("content-length")}));
      }
      if(response.ok&&/^image\/(?:jpeg|jpg|pjpeg|png|webp)(?:;|$)/i.test(type)){
        const attempt={file:fileEvidence(String(input),id).file,declaredLength:response.headers.get("content-length")};
        try{
          const bytes=await readBounded(response,2_000_000);
          const size=inspectRasterImage(bytes);
          photoAttempts.push({...attempt,bytes:bytes.length,size});
          downloaded.push({url:String(input),digest:hash(bytes),bytes:bytes.length,size});
          return replay(response,bytes);
        }catch(error){
          photoAttempts.push({...attempt,error:error instanceof Error?error.message:"unknown"});
          throw error;
        }
      }
      if(response.ok&&!discovery&&/^(?:application\/(?:json|javascript|x-javascript)|text\/(?:javascript|json))(?:;|$)/i.test(type)){
        const bytes=await readBounded(response,1_500_000);
        try{ranked=parseShopifyProduct(JSON.parse(new TextDecoder().decode(bytes)),new URL(source))?.imageUrls??[];}catch{/* importer makes its own decision */}
        return replay(response,bytes);
      }
      if (response.ok && /text\/html|application\/xhtml\+xml/i.test(type)) {
        const { bytes, truncated } = await readBoundedPrefix(response, 2_500_000);
        const html = new TextDecoder().decode(bytes);
        if(!discovery){
          try{ranked=parseProduct(html,new URL(String(input)),{requireExplicitIdentity:truncated})?.imageUrls??[];}catch{/* importer makes its own decision */}
        }
        // Report candidate CDN hosts found in public product metadata for later review.
        const hosts = new Set<string>();
        for (const match of html.matchAll(/https?:\/\/[a-z0-9.-]+\/[^"'<>\s\\]{0,800}\.(?:jpe?g|png|webp)(?:[?"'<>\s\\]|$)/gi)) {
          try { hosts.add(new URL(match[0]).hostname); } catch { /* invalid */ }
          if (hosts.size >= 12) break;
        }
        console.info("COVERAGE_HOSTS",JSON.stringify({id,hosts:[...hosts]}));
        if(!discovery&&["pmelegend","brooklyn"].includes(id)){
          // Bounded evidence about exact published gallery paths, not raw HTML,
          // tracking data, signatures or speculative image URLs.
          const page=new URL(String(input));
          const code=id==="pmelegend"?page.pathname.match(/-([a-z]{3}\d{6,9}-\d{3,6})\/?$/i)?.[1]:page.pathname.match(/-(\d{2,8})\/?$/)?.[1];
          if(code){
            const normalized=html.replace(/&amp;/gi,"&").replace(/\\u002f/gi,"/").replace(/\\u0026/gi,"&").replace(/\\\//g,"/");
            const paths=new Map<string,object>();
            const relevant=new RegExp(code.replace(/[-]/g,"\\-")+"[_-]","i");
            for(const match of normalized.matchAll(/(?:https?:\/\/[a-z0-9.-]+)?\/[^"'<>\\\s]{1,1700}\.(?:jpe?g|png|webp)(?:\?[^"'<>\\\s]{0,800})?/gi)){
              if(paths.size>=60)break;
              try{
                const url=new URL(match[0],page);
                if(!retailerUrl(url.href,id,true)||!relevant.test(decodeURIComponent(url.pathname)))continue;
                const keys=[...url.searchParams.keys()].slice(0,12);
                const sizes=Object.fromEntries(["w","h","width","height","sw","sh"].filter(key=>/^\d{1,5}$/.test(url.searchParams.get(key)??"")).map(key=>[key,url.searchParams.get(key)]));
                const path=url.pathname.slice(0,500);
                paths.set(url.hostname+path+JSON.stringify(sizes),{host:url.hostname,path,keys,sizes});
              }catch{/* malformed URL */}
            }
            console.info("COVERAGE_GALLERY",JSON.stringify({id,code,truncated,paths:[...paths.values()]}));
          }
        }
        if (truncated) console.info("HTML byte limit reached; exact product identity required");
        return replay(response,bytes);
      }
      return response;
    };
    try {
      if (!source) {
        discovery=true;
        const listing = new URL(listings[id] ?? "https://"+shop.pages[0]+"/");
        const response = await getRetailerResponse(listing,id,false,AbortSignal.timeout(9000),diagnosticFetch);
        const html = new TextDecoder().decode(await readBounded(response.response,2_500_000));
        source = findProductLink(html,response.url,id);
        discovery=false;
        if (!source) {
          console.info("COVERAGE",JSON.stringify({id,status:"no_product_link",http:lastStatus}));
          return;
        }
      }
      const target = retailerUrl(source,id);
      expect(target).not.toBeNull();
      const result = await fetchRetailerProduct(target!,diagnosticFetch);
      const status = result.image && result.category && result.colors.length ? "complete" : result.category ? "partial" : "unclassified";
      const selected=result.image?downloaded.find(entry=>entry.digest===hash(Buffer.from(result.image!.base64,"base64"))):undefined;
      const selectedPhoto=selected?{...fileEvidence(selected.url,id,target!.url),size:selected.size,bytes:selected.bytes}:null;
      console.info("COVERAGE",JSON.stringify({id,status,name:result.name,category:result.category??null,colors:result.colors,photo:result.image?.contentType??null,source:new URL(result.sourceUrl).pathname,selectedPhoto,ranked:ranked.slice(0,8).map(url=>fileEvidence(url,id,target!.url)),attempted:downloaded.length,photoAttempts}));
      expect(result.name.length).toBeGreaterThan(0);
    } catch(error) {
      console.info("COVERAGE",JSON.stringify({id,status:"unavailable",http:lastStatus,error:error instanceof Error?error.message:"unknown"}));
      // Network availability is a diagnostic, not a deterministic regression.
    }
  }, 35_000);
});
