// These functions are passed to chrome.scripting.executeScript. Keep them
// self-contained: no extension host privileges for cross-origin requests.
// They run only in the user-selected, top-level, currently opened tab.
export function readOpenedProduct(expected){
  if(location.href!==expected||location.protocol!=="https:"||window!==window.top)return null;
  const metaNames=new Set(["og:title","og:type","og:url","og:image","og:image:url","og:image:secure_url","product:brand","product:color","product:colour","product:category","product:price:amount","product:retailer_item_id"]);
  const stop=Array.from(document.querySelectorAll('meta[name="robots" i],meta[name="tdm-reservation" i],meta[name="googlebot" i]')).some(node=>{
    const value=node.getAttribute("content")??"";
    return /(?:^|[\s,:;])(?:noai|noimageai|noimageindex|noarchive)(?:$|[\s,:;])/i.test(value)||(node.getAttribute("name")?.toLowerCase()==="tdm-reservation"&&value.trim()==="1");
  });
  if(stop)return {blocked:true};
  const fragments=[];
  const observed=new Set();
  let total=0;
  function add(value){
    if(value.length>500000||total+value.length>1000000)return;
    fragments.push(value);total+=value.length;
  }
  function note(value){
    if(!value||value.length>2048||observed.size>=400)return;
    try{const u=new URL(value,location.href);if(u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash)observed.add(u.href);}catch{}
  }
  function srcset(value){
    let i=0;
    while(i<value.length&&observed.size<400){
      while(i<value.length&&/[\s,]/.test(value[i]))i++;
      const start=i;
      while(i<value.length&&!/\s/.test(value[i]))i++;
      const token=value.slice(start,i);
      if(!token)break;
      note(token.replace(/,+$/,""));
      if(token.endsWith(","))continue;
      while(i<value.length&&value[i]!==",")i++;
      if(i<value.length)i++;
    }
  }
  // Preserve all explicit canonical declarations. Dropping a conflicting
  // canonical URL would defeat the shared parser's exact-product checks.
  const canonicals=Array.from(document.querySelectorAll('link[rel]')).filter(node=>node.getAttribute("rel")?.toLowerCase().split(/\s+/).includes("canonical"));
  if(canonicals.length>16)return null;
  for(const node of canonicals){
    const value=node.getAttribute("href")??"";
    if(!value||value.length>2048)return null;
    const el=document.createElement("link");el.setAttribute("rel","canonical");el.setAttribute("href",value);add(el.outerHTML);
  }
  for(const node of Array.from(document.querySelectorAll("meta[property],meta[name]")).slice(0,160)){
    const property=(node.getAttribute("property")??node.getAttribute("name")??"").toLowerCase();
    if(!metaNames.has(property))continue;
    const value=node.getAttribute("content")??"";
    if(value.length>2048)continue;
    const el=document.createElement("meta");el.setAttribute("property",property);el.setAttribute("content",value);add(el.outerHTML);
    if(property.startsWith("og:image"))note(value);
  }
  for(const node of Array.from(document.querySelectorAll('script[type="application/ld+json"]')).slice(0,20)){
    const value=node.textContent??"";
    if(value.length>500000)continue;
    // Inert text only. Never copy page scripts, forms, cookies or session data.
    add('<script type="application/ld+json">'+value.replace(/<\/script/gi,"<\\/script")+'</script>');
  }
  for(const node of Array.from(document.querySelectorAll("img, picture source")).slice(0,180)){
    const el=document.createElement(node.tagName.toLowerCase());
    for(const key of ["src","srcset","data-src","data-srcset","alt","title","data-view","data-view-type","data-image-type","data-photo-type","data-is-packshot","data-is-on-model","data-mannequin-visible"]){
      const value=node.getAttribute(key);
      if(!value||value.length>8192)continue;
      el.setAttribute(key,value);
      if(key==="src"||key==="data-src")note(value);
      if(key==="srcset"||key==="data-srcset")srcset(value);
    }
    add(el.outerHTML);
    // The browser may load a small responsive rendition. Keep the published
    // original src and its labels; record the chosen rendition separately.
    if(node instanceof HTMLImageElement&&node.currentSrc&&node.currentSrc.length<=2048){
      note(node.currentSrc);
      if(node.currentSrc!==node.getAttribute("src")){el.setAttribute("src",node.currentSrc);add(el.outerHTML);}
    }
  }
  return {url:location.href,html:fragments.join("\n"),observed:[...observed]};
}

export async function copyOpenedPhoto(expected,photo){
  if(location.href!==expected||location.protocol!=="https:"||window!==window.top||typeof photo!=="string"||photo.length>2048)return null;
  const target=new URL(photo);
  if(target.protocol!=="https:"||target.username||target.password||target.port||target.hash)return null;
  // A second page-level check, to avoid reading a different product after
  // navigation. Only an exact URL published by an image element or OG tag.
  const values=[];
  for(const node of Array.from(document.querySelectorAll("img,picture source,meta[property^='og:image']")).slice(0,340)){
    for(const key of ["src","data-src","content"])if(node.getAttribute(key))values.push(node.getAttribute(key));
    if(node instanceof HTMLImageElement&&node.currentSrc)values.push(node.currentSrc);
    for(const key of ["srcset","data-srcset"]){
      const value=node.getAttribute(key)??"";
      if(value.length>8192)continue;
      let i=0;
      while(i<value.length&&values.length<2000){
        while(i<value.length&&/[\s,]/.test(value[i]))i++;
        const start=i;while(i<value.length&&!/\s/.test(value[i]))i++;
        const token=value.slice(start,i);if(!token)break;
        values.push(token.replace(/,+$/,""));
        if(token.endsWith(","))continue;
        while(i<value.length&&value[i]!==",")i++;if(i<value.length)i++;
      }
    }
  }
  const exact=values.some(value=>{try{return typeof value==="string"&&value.length<=2048&&new URL(value,location.href).href===target.href;}catch{return false;}});
  if(!exact)return null;
  const denied=Array.from(document.querySelectorAll('meta[name="robots" i],meta[name="tdm-reservation" i],meta[name="googlebot" i]')).some(node=>{
    const value=node.getAttribute("content")??"";
    return /(?:^|[\s,:;])(?:noai|noimageai|noimageindex|noarchive)(?:$|[\s,:;])/i.test(value)||(node.getAttribute("name")?.toLowerCase()==="tdm-reservation"&&value.trim()==="1");
  });
  if(denied)return null;
  // Ordinary browser request in the page context, with normal CORS, no
  // authentication cookies, no redirect, no proxy and no retry on failure.
  const response=await fetch(target.href,{credentials:"omit",mode:"cors",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(8000)});
  const reserved=response.headers.get("tdm-reservation")??"";
  const robots=response.headers.get("x-robots-tag")??"";
  const type=(response.headers.get("content-type")??"").split(";")[0].trim().toLowerCase();
  if(!response.ok||response.url!==target.href||reserved.trim()==="1"||/(?:^|[\s,:;])(?:noai|noimageai|noimageindex|noarchive)(?:$|[\s,:;])/i.test(robots)||
    !["image/jpeg","image/png","image/webp"].includes(type)||Number(response.headers.get("content-length")??0)>2000000||!response.body){
    await response.body?.cancel();return null;
  }
  const reader=response.body.getReader(),chunks=[];
  let size=0;
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      size+=value.length;if(size>2000000){await reader.cancel();return null;}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  if(location.href!==expected||!size)return null;
  const bytes=new Uint8Array(size);
  let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  let binary="";for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {contentType:type,base64:btoa(binary)};
}
