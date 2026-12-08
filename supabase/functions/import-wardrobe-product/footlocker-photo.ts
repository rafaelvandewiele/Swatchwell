// Public Foot Locker PDP gallery, not its separate colour-tile service.
// Only the observed FLDM tenant, full product number and numbered view.
export function footLockerAsset(url:URL):boolean{
  if(url.hostname!=="assets.footlocker.com"||url.protocol!=="https:"||url.username||url.password||url.port||url.hash||
    !/^\/is\/image\/FLDM\/\d{12}_\d{2}$/.test(url.pathname))return false;
  const keys=[...url.searchParams.keys()];
  if(keys.some(key=>!["bfc","fmt","wid","hei","scl"].includes(key)||url.searchParams.getAll(key).length!==1))return false;
  if(url.searchParams.has("bfc")&&url.searchParams.get("bfc")!=="on")return false;
  if(url.searchParams.has("fmt")&&url.searchParams.get("fmt")!=="webp-alpha")return false;
  if(url.searchParams.has("scl")&&(url.searchParams.get("scl")!=="1"||url.searchParams.has("wid")||url.searchParams.has("hei")))return false;
  for(const key of ["wid","hei"])if(url.searchParams.has(key)&&(!/^[1-9]\d{0,3}$/.test(url.searchParams.get(key)??"")||Number(url.searchParams.get(key))>5760))return false;
  return true;
}

// A published rendition is only a potential fallback. Its actual encoded
// raster must still pass the ordinary size, MIME and byte validation.
export function footLockerRenditionResolution(url:URL,minShort:number,minLong:number):number{
  if(!footLockerAsset(url))return 0;
  const sizes=["wid","hei"].filter(key=>url.searchParams.has(key)).map(key=>Number(url.searchParams.get(key)));
  if(!sizes.length||sizes.some(size=>size<minShort))return 0;
  const largest=Math.max(...sizes);
  if(sizes.length===2&&largest<minLong)return 0;
  return largest;
}
