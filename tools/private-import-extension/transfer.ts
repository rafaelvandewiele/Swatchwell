import {parseProduct,retailerUrl} from "../../supabase/functions/import-wardrobe-product/product.ts";
import {normalizePrivateImportRequestUrl} from "../../supabase/functions/import-wardrobe-product/product-evidence.ts";
import {inspectRasterImage,isFullSizeProductPhoto} from "../../supabase/functions/import-wardrobe-product/image-quality.ts";
import {normalizeImportedProduct,normalizeProductSourceUrl,PRIVATE_PRODUCT_FORMAT,MAX_PRIVATE_PRODUCT_FILE_BYTES,type ImportedProduct} from "../../packages/shared/src/index.ts";

export function parseOpenedProduct(value:unknown,expected:string){
  if(!value||typeof value!=="object")return null;
  const raw=value as Record<string,unknown>;
  if(raw.url!==expected||typeof raw.html!=="string"||raw.html.length>1_000_000||!Array.isArray(raw.observed)||raw.observed.length>400)return null;
  const requestUrl=normalizePrivateImportRequestUrl(expected);
  const source=requestUrl?retailerUrl(requestUrl):null;
  if(!source)return null;
  const result=parseProduct(raw.html,source.url,{requireExplicitIdentity:true});
  if(!result)return null;
  const product=normalizeImportedProduct({...result,sourceUrl:normalizeProductSourceUrl(requestUrl),image:null});
  if(!product)return null;
  const observed=new Set(raw.observed.filter((item):item is string=>typeof item==="string"&&item.length<=2048));
  // Existing ranker orders packshot/front views and excludes known details.
  // Never fetch a reconstructed URL not actually published on this page.
  const photos=result.imageUrls.filter(url=>observed.has(url)&&retailerUrl(url,source.retailer,true)).slice(0,8);
  return {product,photos};
}

export function checkedPhoto(value:unknown){
  if(!value||typeof value!=="object")return null;
  const raw=value as Record<string,unknown>;
  if(typeof raw.base64!=="string"||raw.base64.length>2666668||raw.base64.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw.base64))return null;
  try{
    const bytes=Uint8Array.from(atob(raw.base64),c=>c.charCodeAt(0));
    const info=inspectRasterImage(bytes);
    if(bytes.length>2_000_000||!isFullSizeProductPhoto(info)||info?.contentType!==raw.contentType)return null;
    return {image:{contentType:info.contentType,base64:raw.base64},width:info.width,height:info.height};
  }catch{return null;}
}

export function makeTransfer(product:ImportedProduct):string|null{
  const clean=normalizeImportedProduct(product);
  if(!clean||product.image&&!checkedPhoto(product.image))return null;
  const data=JSON.stringify({format:PRIVATE_PRODUCT_FORMAT,product:clean});
  return new TextEncoder().encode(data).length<=MAX_PRIVATE_PRODUCT_FILE_BYTES?data:null;
}
