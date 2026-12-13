# Active-store photo regression and PUMA variant identity

This change retains the current 10 automatic-import candidates and 96 paused IDs. No transport host, access policy, dependency or quota is added. Fixtures use the documented product links with synthetic responses and a generated JPEG; they are not live retailer/photo certification. Each active store has its own end-to-end handler regression, and Shopify fixtures check selected and unknown variants.

## Changes
- PUMA's observed EU product route retains its opaque two-digit swatch selector in both clients and Edge. Duplicate/malformed swatches fail closed. No inferred colour or permission.
- Competing or repeated image dimension aliases and excessive dimensions cannot transfer same-image labels or become a source-recovery candidate. Bounded numeric dimensions may be ignored for image identity only when unambiguous. Explicitly small rendered candidates are rejected without downloading, while existing exact-source recovery remains available. Raster validation is unchanged.
- The release gate is unchanged: no live verification or rights approval is implied by these fixtures.

## Reference routes
- tyrwhitt: https://www.charlestyrwhitt.com/eu/en_IE/pure-merino-zip-neck-jumper---olive-green/KNJ0432OLV.html
- uniqlo: https://www.uniqlo.com/be/en/products/E486578-000/00?colorDisplayCode=65
- colorfulstandard: https://colorfulstandard.com/products/organic-button-down-shirt-shirt-polar-blue-male
- ami: https://www.amiparis.com/en-be/products/blue-cotton-shirt-with-ami-de-coeur-hsh958co03074844
- brooklyn: https://www.brooklyn.be/nl/twelve-ounce-lichtblauw-the-oxford-hemd-blauw-201887186-1264
- danjohn: https://danjohn.com/it-it/products/camicia-misto-lino-coreana-a-righe-celeste
- e5: https://www.e5.be/nl/matinique-blauw-hemd-regular-fit-30205626-8337249
- bellerose: https://bellerose.com/products/men-shirts-gollip-blue-fog
- arte: https://arte-antwerp.com/products/pink-serial-t-shirt-white
- noexcess: https://no-excess.com/products/sedoc-travel-shirt-dark-brown

PUMA: https://eu.puma.com/be/nl/pd/puma-sport-logo-play-tee-men/694317?swatch=02 (recorded route; current live retrieval unavailable).
