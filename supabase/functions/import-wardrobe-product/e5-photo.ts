import {e5SelectedArticle} from "./storefront-selection.ts";

// e5's public product data sometimes embeds an entire HTTPS CDN URL inside
// a Magento media path. Recover only the explicitly published inner URL;
// do not invent a rendition, execute a redirect or accept a foreign host.
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&!u.search&&u.href.length<=2048&&!/%(?:2f|5c|00|2e)/i.test(u.pathname);
const wrapper="/media/catalog/product/";
export function isE5NestedMediaPath(u:URL):boolean{
  return ["e5.be","www.e5.be","e5mode.be","www.e5mode.be"].includes(u.hostname)&&u.pathname.startsWith(wrapper)&&/^https?:/i.test(u.pathname.slice(wrapper.length));
}
// Only the documented medium rendition family gets the new article guard.
// Do not remove support for previously accepted, unreviewed e5 CDN paths.
export function isE5PublishedMediaPath(u:URL):boolean{
  return u.hostname==="cdn.e5.be"&&u.pathname.startsWith("/products/magento/medium/");
}
export function e5PublishedPhoto(u:URL,page:URL):URL|null{
  const article=e5SelectedArticle(page);
  if(!article||!safe(u))return null;
  let candidate=u;
  if(isE5NestedMediaPath(u)){
    const inner=u.pathname.slice(wrapper.length);
    // Only the observed HTTPS CDN reference. Other encodings and embedded
    // URL schemes are not evidence of this article's published photo.
    if(!inner.startsWith("https://cdn.e5.be/"))return null;
    try{candidate=new URL(inner);}catch{return null;}
  }
  if(!safe(candidate)||candidate.hostname!=="cdn.e5.be")return null;
  // The actual NL/FR product metadata also publishes an unnumbered
  // primary image. Its article must match; it is not an alias for a view.
  const m=candidate.pathname.match(/^\/products\/magento\/medium\/[a-z0-9][a-z0-9-]{2,180}-(\d{7})(?:-(\d{2}))?\.jpg$/i);
  return m?.[1]===article.article?candidate:null;
}
export function e5PhotoResponse(actual:URL,page:URL,requested:URL):boolean{
  const a=e5PublishedPhoto(actual,page),r=e5PublishedPhoto(requested,page);
  // The actual transport is always the direct CDN URL, not its broken
  // wrapper. Require the exact filename/view and no additional transforms.
  return !!a&&!!r&&a.href===actual.href&&r.href===requested.href&&a.href===r.href;
}
