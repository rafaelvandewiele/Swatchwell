// Mayerline publishes an ImageKit SEO wrapper around colour-specific assets.
// The URL's di transform can silently substitute a 404 image. Never fetch it.
export function mayerlineProductCode(page:URL):string|null{
  if(page.protocol!=="https:"||page.username||page.password||page.port||!["mayerline.be","www.mayerline.be"].includes(page.hostname))return null;
  const match=page.pathname.match(/^\/nl-be\/(?:shop-mayerline|shop-ameline|shop-op-categorie)\/onze-collectie\/[a-z0-9-]{1,100}\/[a-z0-9-]{1,180}\/(\d{6}[a-z]{3})(?:\d{2}|XS|S|M|L|XL|XXL)?\.html$/i);
  return match?.[1].toUpperCase()??null;
}

// Compare only a redundant, exact colour selection on the observed path.
// Tracking parameters are not product selectors; every other query key is.
function mayerlineProductKeys(page:URL):string[]{
  const keys:string[]=[];
  page.searchParams.forEach((_value,key)=>{if(!/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i.test(key))keys.push(key);});
  return keys;
}
export function mayerlineRedundantColour(page:URL,key:string):boolean{
  const article=mayerlineProductCode(page);
  if(!article)return false;
  const keys=mayerlineProductKeys(page);
  if(keys.length!==1||keys[0]!==key||page.searchParams.getAll(key).length!==1)return false;
  const full=page.pathname.split("/").pop()?.replace(/\.html$/i,"").toUpperCase()??"";
  const variant=key.match(/^dwvar_([a-z0-9]+)_color$/i)?.[1]?.toUpperCase();
  return (variant===article.slice(0,6)||variant===full)&&page.searchParams.get(key)?.toUpperCase()===article.slice(6);
}
function selectedArticle(page:URL):string|null{
  const article=mayerlineProductCode(page);
  if(!article)return null;
  const keys=mayerlineProductKeys(page);
  return keys.length===0||keys.length===1&&mayerlineRedundantColour(page,keys[0])?article:null;
}

export function mayerlineImageAsset(url:URL):string|null{
  if(url.hostname!=="media.mayerline.be"||url.protocol!=="https:"||url.username||url.password||url.port||url.search||url.hash||/%(?:2f|5c|00|2e)/i.test(url.pathname))return null;
  const direct=url.pathname.match(/^\/may\/products\/images\/(\d{6}[a-z]{3}_\d{1,3}(?:_l(?:_model)?)?)\.jpg$/i);
  if(direct)return direct[1];
  const wrapped=url.pathname.match(/^\/ik-seo\/may\/products\/images\/(\d{6}[a-z]{3}_\d{1,3}(?:_l(?:_model)?)?)\/([^/]+)\/[a-z0-9-]{1,200}\.jpg$/i);
  if(!wrapped)return null;
  let transform:string;
  try{transform=decodeURIComponent(wrapped[2]);}catch{return null;}
  if(!/^tr:(?:di-@@may@@products@@images@@404\.jpg,)?w-[1-9]\d{0,4}$/i.test(transform))return null;
  return wrapped[1];
}

export function mayerlinePhotoSource(url:URL,page:URL):URL|null{
  const article=selectedArticle(page),asset=mayerlineImageAsset(url);
  if(!article||!asset||!asset.toUpperCase().startsWith(article+"_"))return null;
  return new URL("/may/products/images/"+asset+".jpg",url.origin);
}
