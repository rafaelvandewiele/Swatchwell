# Retailer catalog (106 retailer families)

**Current release scope (9 December 2026, draft #117):** the 106 entries below are the internal technical catalogue, not public automatic-import availability. The candidate release list is AMI Paris, Arte Antwerp, Bellerose, Brooklyn, Charles Tyrwhitt, Colorful Standard, Dan John, No Excess, Uniqlo, e5 (10 stores). The other 96 are paused at the production handler and client controls. This is based on historical complete diagnostics, not current live certification; actual deployment and validation are still pending. See [the development roadmap](development-roadmap.md) and [QA ledger](retailer-qa-ledger.md).


Recognized official storefronts, not a guarantee that every product can be imported. See the live diagnostic for individual results. No paid scraping service or unrestricted URL fetching is used.

| Store | Storefront domains | Import route |
| --- | --- | --- |
| Suitsupply | `suitsupply.com` | Product JSON-LD / Open Graph / microdata |
| Charles Tyrwhitt | `charlestyrwhitt.com`, `ctshirts.com` | Product JSON-LD / Open Graph / microdata |
| Massimo Dutti | `massimodutti.com` | Product JSON-LD / Open Graph / microdata |
| Zara | `zara.com` | Product JSON-LD / Open Graph / microdata |
| Ralph Lauren | `ralphlauren.com`, `ralphlauren.eu`, `ralphlauren.nl`, `ralphlauren.be` | Product JSON-LD / Open Graph / microdata |
| H&M | `hm.com` | Product JSON-LD / Open Graph / microdata |
| Uniqlo | `uniqlo.com` | Product JSON-LD / Open Graph / microdata |
| Zalando | `zalando.be`, `fr.zalando.be`, `zalando.nl`, `zalando.de`, `zalando.fr`, `zalando.com` | Exact colour-specific article JSON-LD / canonical Open Graph; published same-asset image renditions (draft; live access unverified) |
| Mango | `mango.com` | Product JSON-LD / Open Graph / microdata |
| COS | `cos.com` | Product JSON-LD / Open Graph / microdata |
| ARKET | `arket.com` | Product JSON-LD / Open Graph / microdata |
| ASOS | `asos.com` | Product JSON-LD / Open Graph / microdata |
| Dickies | `dickieslife.com`, `dickies.com`, `dickies.eu` | Product JSON-LD / Open Graph / microdata; exact current Belgian article and gallery |
| Colorful Standard | `colorfulstandard.com` | Public Shopify Product Ajax API for recognized product paths; otherwise HTML |
| Portuguese Flannel | `portugueseflannel.com` | Public Shopify Product Ajax API for recognized product paths; otherwise HTML |
| Boggi Milano | `boggi.com` | Product JSON-LD / Open Graph / microdata |
| Jack & Jones | `jackjones.com` | Product JSON-LD / Open Graph / microdata |
| AMI Paris | `amiparis.com` | Public Shopify Product Ajax API for recognized product paths; otherwise HTML |
| Carhartt WIP | `carhartt-wip.com` | Product JSON-LD / Open Graph / microdata |
| Brooklyn | `brooklyn.be` | Product JSON-LD / Open Graph / microdata |
| Dan John | `danjohn.com` | Public Shopify Product Ajax API for recognized product paths; otherwise HTML |
| PME Legend | `pme-legend.com` | Product JSON-LD / Open Graph / microdata |
| Carhartt | `carhartt.com` | Product JSON-LD / Open Graph / microdata |
| JBC | `jbc.be` | Product JSON-LD / Open Graph / microdata |
| ZEB | `zeb.be` | Public Shopify Product Ajax API for recognized product paths; otherwise HTML |
| e5 | `e5.be`, `e5mode.be` | Product JSON-LD / Open Graph / microdata |
| C&A | `c-and-a.com` | Product JSON-LD / Open Graph / microdata |
| WE Fashion | `wefashion.com` | Product JSON-LD / Open Graph / microdata |
| Bel&Bo | `bel-bo.be` | Product JSON-LD / Open Graph / microdata |
| INNO | `inno.be` | Product JSON-LD / Open Graph / microdata; observed UUID product routes, editorial library images excluded |
| Torfs | `torfs.be` | Product JSON-LD / Open Graph / microdata |
| A.S.Adventure | `asadventure.com` | Product JSON-LD / Open Graph / microdata |
| Veritas | `veritas.be` | Product JSON-LD / Open Graph / microdata |
| Bellerose | `bellerose.com` | Public Shopify Product Ajax API for recognized product paths; otherwise HTML |
| Essentiel Antwerp | `essentiel-antwerp.com` | Product JSON-LD / Open Graph / microdata |
| Arte Antwerp | `arte-antwerp.com` | Public Shopify Product Ajax API for recognized product paths; otherwise HTML |
| CKS | `cks-fashion.com` | Product JSON-LD / Open Graph / microdata |
| LolaLiza | `lolaliza.com` | Product JSON-LD / Open Graph / microdata |
| Xandres | `xandres.com` | Product JSON-LD / exact canonical Open Graph on observed routes |
| Mayerline | `mayerline.be` | Product JSON-LD / exact canonical Open Graph; scoped ImageKit gallery |
| Paprika | `paprika-shopping.be`, `paprika-shopping.com` | Public Shopify Product Ajax candidate on Belgian host; HTML otherwise |
| River Woods | `riverwoods.net` | Product JSON-LD / Open Graph / microdata |
| Selected | `selected.com` | Product JSON-LD / Open Graph / microdata |
| ONLY | `only.com` | Product JSON-LD / Open Graph / microdata |
| Vero Moda | `veromoda.com` | Product JSON-LD / Open Graph / microdata |
| NAME IT | `nameit.com` | Product JSON-LD / Open Graph / microdata |
| PIECES | `pieces.com` | Product JSON-LD / Open Graph / microdata |
| VILA | `vila.com` | Product JSON-LD / Open Graph / microdata |
| Bershka | `bershka.com` | Product JSON-LD / Open Graph / microdata |
| Pull&Bear | `pullandbear.com` | Product JSON-LD / Open Graph / microdata |
| Stradivarius | `stradivarius.com` | Product JSON-LD / Open Graph / microdata; exact Belgian article and explicit variant identity |
| Reserved | `reserved.com` | Product JSON-LD / Open Graph / microdata; exact Belgian colour article |
| Sinsay | `sinsay.com` | Product JSON-LD / Open Graph / microdata; observed German colour article route |
| Primark | `primark.com` | Product JSON-LD / Open Graph / microdata; exact Belgian colour article and scoped Amplience Primark tenant |
| Kiabi | `kiabi.be`, `kiabi.com` | Product JSON-LD / Open Graph / microdata; exact Belgian P/C product route and metadata-anchored scoped media |
| HEMA | `hema.be`, `hema.nl`, `hema.com` | Product JSON-LD / Open Graph / microdata |
| Next | `next.be`, `nextdirect.com`, `next.co.uk` | Product JSON-LD / Open Graph / microdata; exact Belgian article and scoped image-only CDN |
| Marks & Spencer | `marksandspencer.com` | Product JSON-LD / Open Graph / microdata |
| ABOUT YOU | `aboutyou.be`, `aboutyou.nl`, `aboutyou.de`, `aboutyou.com` | Product JSON-LD / Open Graph / microdata |
| Peek & Cloppenburg | `peek-cloppenburg.be`, `peek-cloppenburg.nl`, `peek-cloppenburg.de` | Product JSON-LD / Open Graph / microdata; observed German product number route |
| Tommy Hilfiger | `tommy.com` | Product JSON-LD / Open Graph / microdata |
| Calvin Klein | `calvinklein.be`, `calvinklein.nl`, `calvinklein.com` | Product JSON-LD / Open Graph / microdata; exact observed Belgian menswear colour article |
| BOSS / HUGO | `hugoboss.com` | Product JSON-LD / Open Graph / microdata |
| GANT | `gant.be`, `gant.nl`, `gant.com` | Product JSON-LD / Open Graph / microdata |
| Lacoste | `lacoste.com` | Product JSON-LD / Open Graph / microdata |
| Fred Perry | `fredperry.com` | Product JSON-LD / Open Graph / microdata |
| Scotch & Soda | `scotch-soda.com`, `scotchandsoda.com` | Product JSON-LD / Open Graph / microdata |
| Superdry | `superdry.be`, `superdry.com` | Product JSON-LD / Open Graph / microdata |
| Marc O'Polo | `marc-o-polo.com` | Product JSON-LD / Open Graph / microdata |
| State of Art | `stateofart.com`, `stateofart.be` | Public Shopify Product Ajax candidate / HTML |
| Cast Iron | `castiron.com`, `castiron.pme-legend.com` | Product JSON-LD / Open Graph / microdata |
| Vanguard | `vanguard-clothing.com`, `vanguard.pme-legend.com` | Product JSON-LD / Open Graph / microdata |
| No Excess | `no-excess.com` | Public Shopify Product Ajax API for recognized product paths; otherwise HTML |
| OLYMP | `olymp.com` | Product JSON-LD / Open Graph / microdata |
| ETERNA | `eterna.de` | Product JSON-LD / Open Graph / microdata |
| Seidensticker | `seidensticker.com` | Product JSON-LD / Open Graph / microdata |
| Hackett London | `hackett.com` | Product JSON-LD / Open Graph / microdata; observed EU style/colour selection and scoped image server |
| Brooks Brothers | `brooksbrothers.com`, `brooksbrothers.eu` | Product JSON-LD / Open Graph / microdata; observed EU numeric shirt colour article and same-host image path |
| Les Deux | `lesdeux.com` | Product JSON-LD / Open Graph / microdata |
| Dstrezzed | `dstrezzed.com` | Public Shopify Product Ajax API for recognized product paths; otherwise HTML |
| ARMEDANGELS | `armedangels.com` | Product JSON-LD / Open Graph / microdata |
| Levi's | `levi.com` | Product JSON-LD / Open Graph / microdata |
| G-STAR | `g-star.com` | Product JSON-LD / Open Graph / microdata |
| Diesel | `diesel.com` | Product JSON-LD / Open Graph / microdata |
| Replay | `replayjeans.com` | Product JSON-LD / Open Graph / microdata |
| Lee | `lee.com` | Product JSON-LD / Open Graph / microdata |
| Wrangler | `wrangler.com` | Product JSON-LD / Open Graph / microdata |
| Nike | `nike.com` | Product JSON-LD / Open Graph / microdata |
| adidas | `adidas.be`, `adidas.nl`, `adidas.com` | Product JSON-LD / Open Graph / microdata |
| PUMA | `puma.com` | Product JSON-LD / Open Graph / microdata |
| New Balance | `newbalance.be`, `newbalance.eu`, `newbalance.com` | Product JSON-LD / Open Graph / microdata |
| ASICS | `asics.com` | Product JSON-LD / Open Graph / microdata |
| Converse | `converse.com` | Product JSON-LD / Open Graph / microdata |
| Vans | `vans.be`, `vans.com` | Product JSON-LD / Open Graph / microdata; exact current Belgian colour article and scoped published EU media |
| Decathlon | `decathlon.be`, `decathlon.fr`, `decathlon.nl`, `decathlon.com` | Product JSON-LD / Open Graph / microdata |
| JD Sports | `jdsports.be`, `jdsports.nl`, `jdsports.com` | Product JSON-LD / Open Graph / microdata; exact observed Belgian article route, individually confirmed footwear codes |
| Foot Locker | `footlocker.be`, `footlocker.eu`, `footlocker.nl` | Product JSON-LD / Open Graph / microdata |
| SNIPES | `snipes.be`, `snipes.com` | Product JSON-LD / Open Graph / microdata; exact Belgian article route; no new unverified image host |
| Sarenza | `sarenza.be`, `sarenza.com` | Product JSON-LD / Open Graph / microdata; exact Belgian PCID and scoped published gallery |
| Clarks | `clarks.com` | Product JSON-LD / Open Graph / microdata; exact observed colour article and scoped Amplience Clarks tenant |
| Timberland | `timberland.be`, `timberland.com` | Product JSON-LD / Open Graph / microdata; exact current Belgian colour article and scoped published EU media |
| The North Face | `thenorthface.be`, `thenorthface.com` | Product JSON-LD / Open Graph / microdata; selected Belgian colour/style, scoped published asset renditions |
| Patagonia | `patagonia.com` | Product JSON-LD / Open Graph / microdata |
| Columbia | `columbiasportswear.be`, `columbiasportswear.fr`, `columbia.com` | Product JSON-LD / Open Graph / microdata; exact Belgian style-bound colour selection and scoped gallery |
| Birkenstock | `birkenstock.com` | Product JSON-LD / Open Graph / microdata |


For the individual historical audit results, including the later addition of Notre, see [retailer QA ledger](retailer-qa-ledger.md). Recognition of a storefront is not a guarantee of photo access or live import success.
