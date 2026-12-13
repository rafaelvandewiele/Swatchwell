import {it,expect} from "vitest";
import {suggestProductFromLink} from "./product-link-hints";
import {isActiveImportUrl} from "./retailer-release";
const links=[
 "https://www.zalando.be/polo-ralph-lauren-custom-slim-fit-mesh-polo-shirt-longsleeve-pale-cream-po222p0lk-a11.html",
 "https://fr.zalando.be/polo-ralph-lauren-long-sleeve-t-shirt-a-manches-longues-spring-navy-heather-po222p0mb-k11.html",
];
it.each(links)("uses observed complete Belgian article category for %s",page=>{
 expect(suggestProductFromLink(page+"?size=s&utm_source=fixture")).toMatchObject({sourceUrl:page,category:"Polo shirts",brand:"Polo Ralph Lauren"});
 expect(suggestProductFromLink(page)?.color).toBeUndefined();
 expect(suggestProductFromLink(page+"?size=s&color=red")).toBeNull();
 expect(isActiveImportUrl(page)).toBe(false);
});
