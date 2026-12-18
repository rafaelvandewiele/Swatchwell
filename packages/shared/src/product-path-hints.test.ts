import {describe,it,expect} from "vitest";
import {suggestProductFromLink} from "./product-link-hints";
import {normalizeProductSourceUrl,normalizePrivateImportRequestUrl} from "./product-source";
import {isActiveImportUrl} from "./retailer-release";

const examples=[
  [
    "Ralph Lauren",
    "https://www.ralphlauren.be/en/classic-fit-oxford-shirt-100117243.html",
    "Shirts",
    "Ralph Lauren",
    false
  ],
  [
    "Jack & Jones",
    "https://www.jackjones.com/nl-be/product/12289342_2078_1236630/slim-fit-overhemd-kraag-overhemd",
    "Shirts",
    "Jack & Jones",
    true
  ],
  [
    "Selected",
    "https://www.selected.com/nl-be/p/katoenen-overhemd/16101696_ChocolateChip_1310601",
    "Shirts",
    "Selected",
    true
  ],
  [
    "VILA",
    "https://www.vila.com/nl-be/visofie-lange-mouwen-overhemd-14121998_CoffeeBean_1339664.html",
    "Shirts",
    "VILA",
    true
  ],
  [
    "PIECES",
    "https://www.pieces.com/nl-be/pceverett-loose-overhemd-17167784_CoffeeQuartz_1333214.html",
    "Shirts",
    "PIECES",
    true
  ],
  [
    "JBC",
    "https://www.jbc.be/nl-be/heren/kleding/hemden/blauw-hemd-slim-fit-lichtblauw-iveo/318946BLL.html",
    "Shirts",
    null,
    true
  ],
  [
    "ASOS",
    "https://www.asos.com/nl/asos-design/asos-design-regular-fit-oxford-overhemd-in-blauw/prd/211324690",
    "Shirts",
    null,
    false
  ],
  [
    "CKS",
    "https://www.cks-fashion.com/nl-nl/blouse-korte-mouwen-rosaline-blauw-143727BLM.html",
    "Shirts",
    "CKS",
    true
  ],
  [
    "Veritas",
    "https://www.veritas.be/nl_be/effen-thermosokken-met-comfortboord-118159560002-i40",
    "Accessories",
    null,
    true
  ],
  [
    "C&A",
    "https://www.c-and-a.com/be/nl/shop/business-overhemd-regular-fit-kent-strijkvrij-gestreept-2258399/2",
    "Shirts",
    null,
    true
  ],
  [
    "GANT",
    "https://gant.com/p/classic-regular-oxford-shirt-white/3000200-110",
    "Shirts",
    "GANT",
    false
  ],
  [
    "Superdry",
    "https://www.superdry.be/be-nl/heren/hemden/katoenen-lumberjack-overhemd-met-lange-mouwen-277859.html",
    "Shirts",
    "Superdry",
    false
  ],
  [
    "BOSS / HUGO",
    "https://www.hugoboss.com/be/t-shirt-van-stretchkatoen/hbeu50542968_237.html",
    "T-shirts",
    null,
    true
  ],
  [
    "ETERNA",
    "https://www.eterna.de/eterna-1863-luxury-shirt-modern-fit-hemd-weiss-einfarbig-8217x65920",
    "Shirts",
    "ETERNA",
    false
  ],
  [
    "Boggi Milano",
    "https://www.boggi.com/it_IT/camicia-a-righe-in-cotone-slim-fit-BO25A0416.html?dwvar_BO25A0416_color=LTBL",
    "Shirts",
    "Boggi Milano",
    true
  ],
  [
    "Carhartt WIP",
    "https://www.carhartt-wip.com/en-be/p/l-s-lucas-shirt-blue-bleached-1085",
    "Shirts",
    "Carhartt WIP",
    true
  ],
  [
    "Bel&Bo",
    "https://www.bel-bo.be/nl/bruin-jeanshemd-met-strik-en-studs-1203133.html",
    "Shirts",
    null,
    false
  ],
  [
    "e5",
    "https://www.e5.be/nl/matinique-blauw-hemd-regular-fit-30205626-8337249",
    "Shirts",
    null,
    true
  ],
  [
    "A.S.Adventure",
    "https://www.asadventure.com/nl/p/fynch-hatton-hemd-16098780-A12BCB1024.html",
    "Shirts",
    null,
    true
  ],
  [
    "Marks & Spencer",
    "https://www.marksandspencer.com/embellished-funnel-neck-knitted-top-with-wool/p/clp61248223",
    "Sweaters",
    "Marks & Spencer",
    false
  ]
] as const;
describe("observed product links, one regression per new retailer",()=>{
  it.each(examples)("%s identifies only local garment hints",(_shop,link,category,brand,opaque)=>{
    const hint=suggestProductFromLink(link);
    expect(hint).not.toBeNull();
    expect(hint?.sourceUrl).toBe(normalizeProductSourceUrl(link));
    expect(hint?.category).toBe(category);
    expect(hint?.name.length).toBeGreaterThan(3);
    expect(hint?.brand).toBe(brand??undefined);
    expect(hint).not.toHaveProperty("image");
    if(opaque)expect(hint?.color).toBeUndefined();
    const url=new URL(link);
    url.hostname=url.hostname+".example.org";
    expect(suggestProductFromLink(url.href)).toBeNull();
    expect(suggestProductFromLink(new URL("/account",link).href)).toBeNull();
    expect(suggestProductFromLink(new URL("/collections/blue-shirts",link).href)).toBeNull();
    const unknown=link+(link.includes("?")?"&":"?")+"variant=123&token=private";
    expect(suggestProductFromLink(unknown)?.color).toBeUndefined();
    expect(normalizePrivateImportRequestUrl(unknown)).toBeNull();
    if(_shop==="e5"){
      expect(normalizeProductSourceUrl(unknown)).toBeNull();
      expect(suggestProductFromLink(unknown)).toBeNull();
    }else{
      expect(suggestProductFromLink(unknown)?.sourceUrl).not.toContain("token=");
    }
    // Local hints must not accidentally enable a previously paused retailer.
    expect(isActiveImportUrl(normalizePrivateImportRequestUrl(link))).toBe(_shop==="e5");
  });
  it("uses explicit readable colour text but never guesses opaque article codes",()=>{
    expect(suggestProductFromLink(examples[10][1])?.color).toBe("#FFFFFF");
    expect(suggestProductFromLink(examples[1][1])?.color).toBeUndefined();
    expect(suggestProductFromLink(examples[2][1])?.color).toBeUndefined();
    expect(suggestProductFromLink(examples[7][1])?.color).toBeUndefined();
    expect(suggestProductFromLink(examples[9][1])?.pattern).toBe("striped");
  });
  it("recognises Nike's published direct product links, not its collection pages or opaque colour IDs",()=>{
    for(const link of [
      "https://www.nike.com/be/t/air-force-1-07-lv8-herenschoenen-QyX8jhR0/IM5751-100",
      "https://www.nike.com/be/t/p-6000-schoen-Z6nJN4Ea/CN0149-001"
    ]){
      expect(suggestProductFromLink(link)).toMatchObject({sourceUrl:link,category:"Shoes"});
      expect(suggestProductFromLink(link)?.color).toBeUndefined();
      expect(suggestProductFromLink(link.replace("www.nike.com","www.nike.com.example.org"))).toBeNull();
      expect(isActiveImportUrl(link)).toBe(false);
    }
    expect(suggestProductFromLink("https://www.nike.com/be/w/heren-schoenen-nik1zy7ok")).toBeNull();
  });
  it("keeps Zalando fallback and exact article identity without claiming its photo is available",()=>{
    const link="https://www.zalando.be/jack-and-jones-premium-hawaii-hemd-relaxed-fit-hawaii-hemd-overhemd-faded-denim-jam22d0gm-k11.html";
    expect(suggestProductFromLink(link)).toMatchObject({sourceUrl:link,category:"Shirts"});
    expect(isActiveImportUrl(link)).toBe(false);
    expect(suggestProductFromLink(link+"?variant=123")?.color).toBeUndefined();
    expect(suggestProductFromLink("https://www.zalando.be/heren-kleding-hemden/")).toBeNull();
  });
});
