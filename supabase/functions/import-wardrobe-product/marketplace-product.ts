// Observed storefront product paths and the retailer's opaque image asset.
// A CDN URL is never proof of a product or colour without a page-bound anchor.
function safeHttps(url: URL): boolean {
  return url.protocol === "https:" && !url.username && !url.password && !url.port && !url.hash;
}

export function aboutYouProductId(page: URL): string | null {
  if (!safeHttps(page) || !["aboutyou.be", "www.aboutyou.be", "aboutyou.nl", "www.aboutyou.nl", "aboutyou.de", "www.aboutyou.de", "aboutyou.com", "www.aboutyou.com"].includes(page.hostname)) return null;
  return page.pathname.match(/^\/p\/[a-z0-9][a-z0-9-]{0,100}\/[a-z0-9][a-z0-9-]{0,180}-(\d{6,10})\/?$/i)?.[1] ?? null;
}

export function tommyProductSku(page: URL): string | null {
  if (!safeHttps(page) || !["be.tommy.com", "nl.tommy.com", "fr.tommy.com", "de.tommy.com"].includes(page.hostname)) return null;
  // The observed menswear article contains the full style + three-character colour suffix.
  return page.pathname.match(/^\/[a-z0-9][a-z0-9-]{2,180}-(mw0mw\d{5}[a-z0-9]{3})\/?$/i)?.[1].toUpperCase() ?? null;
}

export function aboutYouPhotoAsset(url: URL): boolean {
  if (!safeHttps(url) || url.hostname !== "cdn.aboutstatic.com" || !/^\/file\/images\/[a-f0-9]{32}\.jpg$/i.test(url.pathname)) return false;
  for (const [key, value] of url.searchParams) {
    if (url.searchParams.getAll(key).length !== 1) return false;
    if (key === "width" || key === "height") {
      if (!/^[1-9]\d{0,3}$/.test(value) || Number(value) > 5760) return false;
    } else if (key === "quality") {
      if (!/^[1-9]\d{0,2}$/.test(value) || Number(value) > 100) return false;
    } else if (key === "brightness") {
      if (value !== "0.96") return false;
    } else if (key === "trim") {
      if (value !== "1") return false;
    } else return false;
  }
  return url.searchParams.has("width") === url.searchParams.has("height");
}
