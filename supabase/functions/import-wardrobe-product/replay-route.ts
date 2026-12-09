// Observed Replay denim URLs carry style, fabric/wash and colour together.
// Recognise these exact routes only; other Replay product routes stay unchanged.
export function replayProductPath(page:URL):boolean{
  return page.protocol==="https:"&&!page.username&&!page.password&&!page.port&&
    ["replayjeans.com","www.replayjeans.com"].includes(page.hostname)&&
    /^\/(?:be\/(?:en|fr)|nl)\/[a-z0-9][a-z0-9-]{2,180}-m[a-z]?\d{3,5}-\d{3}-[a-z0-9]{3}-[a-z0-9]{3}-\d{3}\/?$/i.test(page.pathname);
}
