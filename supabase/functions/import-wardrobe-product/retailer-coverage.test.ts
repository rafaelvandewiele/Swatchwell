import { describe, expect, it } from "vitest";
import { retailers } from "./retailers";
import { retailerUrl } from "./product";
import { fetchRetailerProduct, getRetailerResponse, readBounded, readBoundedPrefix } from "./fetch-product";

const direct: Record<string,string> = {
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
  "pmelegend": "https://www.pme-legend.com/be/nl/overhemd-met-garment-dye-wassing-en-borstzak-obsidian-bruin-psi2606204-9140"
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

const previous = new Set(["tyrwhitt","massimo","suitsupply","colorfulstandard","ralph","uniqlo","zara","hm"]);
const entries = Object.entries(retailers).filter(([id]) => !previous.has(id));
describe.skipIf(process.env.SWATCHWELL_RETAILER_COVERAGE !== "1")("public retailer coverage diagnostics", () => {
  it.concurrent.each(entries)("%s", async (id, shop) => {
    let source = direct[id];
    let lastStatus: number | undefined;
    const diagnosticFetch: typeof fetch = async (input, init) => {
      const response = await fetch(input,init);
      const type = response.headers.get("content-type") ?? "";
      if (!type.startsWith("image/")) lastStatus = response.status;
      if (retailerUrl(String(input),id,true) && init?.headers && new Headers(init.headers).get("accept")?.startsWith("image/")) {
        console.info("COVERAGE_IMAGE",JSON.stringify({id,host:new URL(String(input)).hostname,http:response.status,mime:type,bytes:response.headers.get("content-length")}));
      }
      if (response.ok && /text\/html|application\/xhtml\+xml/i.test(type)) {
        const { bytes, truncated } = await readBoundedPrefix(response, 2_500_000);
        const html = new TextDecoder().decode(bytes);
        // Report candidate CDN hosts found in public product metadata for later review.
        const hosts = new Set<string>();
        for (const match of html.matchAll(/https?:\/\/[a-z0-9.-]+\/[^"'<>\s\\]{0,800}\.(?:jpe?g|png|webp)(?:[?"'<>\s\\]|$)/gi)) {
          try { hosts.add(new URL(match[0]).hostname); } catch { /* invalid */ }
          if (hosts.size >= 12) break;
        }
        console.info("COVERAGE_HOSTS",JSON.stringify({id,hosts:[...hosts]}));
        const headers = new Headers(response.headers);
        headers.delete("content-encoding");
        headers.set("content-length", String(bytes.byteLength));
        if (truncated) console.info("HTML byte limit reached; exact product identity required");
        return new Response(bytes, { status: response.status, headers });
      }
      return response;
    };
    try {
      if (!source) {
        const listing = new URL(listings[id] ?? "https://"+shop.pages[0]+"/");
        const response = await getRetailerResponse(listing,id,false,AbortSignal.timeout(9000),diagnosticFetch);
        const html = new TextDecoder().decode(await readBounded(response.response,2_500_000));
        source = findProductLink(html,response.url,id);
        if (!source) {
          console.info("COVERAGE",JSON.stringify({id,status:"no_product_link",http:lastStatus}));
          return;
        }
      }
      const target = retailerUrl(source,id);
      expect(target).not.toBeNull();
      const result = await fetchRetailerProduct(target!,diagnosticFetch);
      const status = result.image && result.category && result.colors.length ? "complete" : result.category ? "partial" : "unclassified";
      console.info("COVERAGE",JSON.stringify({id,status,name:result.name,category:result.category??null,colors:result.colors,photo:result.image?.contentType??null,source:new URL(result.sourceUrl).pathname}));
      expect(result.name.length).toBeGreaterThan(0);
    } catch(error) {
      console.info("COVERAGE",JSON.stringify({id,status:"unavailable",http:lastStatus,error:error instanceof Error?error.message:"unknown"}));
      // Network availability is a diagnostic, not a deterministic regression.
    }
  }, 30_000);
});
