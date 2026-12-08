import "./popup.css";
import {retailerUrl} from "../../supabase/functions/import-wardrobe-product/product.ts";
import {normalizePrivateImportRequestUrl} from "../../supabase/functions/import-wardrobe-product/product-evidence.ts";
import {readOpenedProduct,copyOpenedPhoto} from "./capture.js";
import {parseOpenedProduct,checkedPhoto,makeTransfer} from "./transfer.ts";

const $=id=>document.getElementById(id);
let snapshot=null,tabId=null,page=null,busy=false,photoUrl=null,previewUrl=null,generation=0;
function status(message){$("status").textContent=message;}
function clearPhoto(){
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl=null;photoUrl=null;
  if(snapshot)snapshot.product.image=null;
  $("preview").removeAttribute("src");$("preview").hidden=true;
  $("remove-photo").hidden=true;$("dimensions").textContent="";
}
function sync(){
  const allowed=$("private-use").checked&&!busy;
  $("capture").disabled=!allowed;
  $("copy-photo").disabled=!allowed||!snapshot?.photos.length;
  $("photos").disabled=!allowed;
  $("export").disabled=!allowed||!snapshot;
  $("remove-photo").disabled=!allowed;
}
$("private-use").addEventListener("change",()=>{
  if(!$("private-use").checked){generation++;clearPhoto();snapshot=null;tabId=null;page=null;$("product").hidden=true;status("");}
  sync();
});
$("capture").addEventListener("click",async()=>{
  if(!$("private-use").checked||busy)return;
  const request=++generation;
  busy=true;clearPhoto();snapshot=null;tabId=null;page=null;$("product").hidden=true;sync();status("Reading the opened page…");
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const requestUrl=normalizePrivateImportRequestUrl(tab?.url);
    if(!tab?.id||!tab.url||!requestUrl||!retailerUrl(requestUrl)){status("Open a supported HTTPS product page with a known product selector first.");return;}
    if(!$("private-use").checked||generation!==request)return;
    const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:readOpenedProduct,args:[tab.url]});
    if(!$("private-use").checked||generation!==request)return;
    if(result?.result?.blocked){status("The page publishes a restrictive usage signal. No import was made.");return;}
    const parsed=parseOpenedProduct(result?.result,tab.url);
    if(!parsed){status("The exact product and colour could not be established. Enter the garment manually.");return;}
    tabId=tab.id;page=tab.url;snapshot=parsed;
    $("name").textContent=parsed.product.name;
    $("details").textContent=[parsed.product.brand,parsed.product.category,parsed.product.colors.join(", ")].filter(Boolean).join(" · ");
    $("photos").replaceChildren();
    parsed.photos.forEach((value,i)=>{
      const option=document.createElement("option");option.value=value;
      option.textContent=(i===0?"Suggested: ":"Alternative: ")+new URL(value).pathname.split("/").pop()?.slice(0,100);
      $("photos").append(option);
    });
    for(const id of ["photo-label","photo-hint","copy-photo"])$(id).hidden=!parsed.photos.length;
    $("product").hidden=false;
    status(parsed.photos.length?"Review the photo choice or export the details only.":"No proven published photo was found. Export the details and add a lawful local photo in Swatchwell.");
  }catch{status("The page could not be read. No content was exported.");}
  finally{busy=false;sync();}
});
$("photos").addEventListener("change",()=>{clearPhoto();status("Copy the newly selected photo only if you may lawfully keep it.");});
$("copy-photo").addEventListener("click",async()=>{
  if(!$("private-use").checked||busy||!snapshot||!tabId||!page)return;
  const selected=$("photos").value,expected=page,active=snapshot,request=++generation;
  if(!active.photos.includes(selected))return;
  busy=true;clearPhoto();sync();status("Copying the selected published photo in the browser…");
  try{
    const [result]=await chrome.scripting.executeScript({target:{tabId},func:copyOpenedPhoto,args:[expected,selected]});
    if(!$("private-use").checked||generation!==request||snapshot!==active||$("photos").value!==selected)return;
    const photo=checkedPhoto(result?.result);
    if(!photo){status("The photo is unavailable, restricted, too large or not full-size. Export the details or choose a lawful local file manually.");return;}
    active.product.image=photo.image;photoUrl=selected;
    const bytes=Uint8Array.from(atob(photo.image.base64),c=>c.charCodeAt(0));
    previewUrl=URL.createObjectURL(new Blob([bytes],{type:photo.image.contentType}));
    $("preview").src=previewUrl;$("preview").hidden=false;$("remove-photo").hidden=false;
    $("dimensions").textContent=photo.width+" × "+photo.height+" px · original encoded bytes";
    status("Check the whole garment, selected colour and view before saving.");
  }catch{status("The browser or retailer refused the image request. No workaround was attempted.");}
  finally{busy=false;sync();}
});
$("remove-photo").addEventListener("click",()=>{clearPhoto();status("The photo has been removed from the local transfer.");sync();});
$("export").addEventListener("click",()=>{
  if(!$("private-use").checked||busy||!snapshot||snapshot.product.image&&photoUrl!==$("photos").value)return;
  const data=makeTransfer(snapshot.product);
  if(!data){status("The local transfer is invalid or too large.");return;}
  const url=URL.createObjectURL(new Blob([data],{type:"application/json"}));
  const link=document.createElement("a");link.href=url;link.download="product.swatchwell.json";link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
  status("Local product file prepared. Select it in Swatchwell and review before saving.");
});
sync();
