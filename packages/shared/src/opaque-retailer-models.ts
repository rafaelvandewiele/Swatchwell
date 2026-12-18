// Individually observed product routes; local editable hints only.
// This module performs no requests or photo discovery and grants no import access.
export type OpaqueModelHint={name:string;category:"Trousers"|"Polo shirts"|"Shoes";brand:string};
type ModelRoute={hint:OpaqueModelHint;comparisonPath?:string};
const tracking=/^(?:utm_[a-z0-9_]+|gclid|fbclid|msclkid|ttclid|dclid|igshid|srsltid|gbraid|gad_source|gad_campaignid)$/i;
const safe=(u:URL)=>u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length<=500&&!/%(?:2f|5c|00|2e)/i.test(u.pathname);
const root=(u:URL)=>u.hostname.replace(/^www\./,"");
const noSelection=(u:URL)=>{let valid=true;u.searchParams.forEach((_v,key)=>{if(!tracking.test(key))valid=false;});return valid;};
const jeansModels:Readonly<Record<string,string>>={d06761:"D-Staq 5-Pocket Slim Jeans",d05385:"D-Staq Slim Jeans",d22565:"D-Staq Slim Jeans",d28239:"Mosa Straight Jeans"};
function route(u:URL):ModelRoute|null{
  if(!safe(u))return null;
  if(root(u)==="g-star.com"){
    // The full code contains style, fabric and colour. Never use the style
    // alone for equality, nor map opaque suffixes to colour names.
    const m=u.pathname.match(/^\/nl_be\/shop\/(?:heren|dames)\/jeans\/([a-z]\d{5})-([a-z0-9]{4})-([a-z0-9]{2,4})\/?$/i);
    if(m){
      const name=jeansModels[m[1].toLowerCase()]??"G-STAR jeans "+m.slice(1).join("-").toUpperCase();
      return {hint:{name,category:"Trousers",brand:"G-STAR"}};
    }
  }
  if(root(u)==="fredperry.com"){
    // Only the confirmed M3600 family, in documented UK, EU and EU-DE
    // breadcrumb routes. Its repeated model token must agree. Keep markets.
    const m=u.pathname.match(/^\/(?:(eu|eu-de)\/)?(?:(men|herren)\/(?:(latest-releases|the-fred-perry-shirt|polo-shirts)\/)?)?m3600-m3600-([a-z0-9]{3})\.html$/i);
    if(m){
      const market=(m[1]??"uk").toLowerCase(),audience=m[2]?.toLowerCase();
      if(market==="uk"&&audience!=="men"||market==="eu"&&audience!=="men"||market==="eu-de"&&audience&&audience!=="herren")return null;
      return {hint:{name:"M3600 Fred Perry shirt",category:"Polo shirts",brand:"Fred Perry"},comparisonPath:"/"+market+"/#fredperry=M3600-"+m[4].toUpperCase()};
    }
  }
  if(root(u)==="birkenstock.com"){
    // Arizona has several material routes; the entire path, including the
    // final opaque colour code and material/width segments, is significant.
    const m=u.pathname.match(/^\/be-nl\/(arizona-eva|arizona-birko-flor|arizona-birko-flor-nubuck|arizona-natural-leather)\/([a-z0-9-]+)-(\d|S\d{6})-eva-([umw])_(\d{1,5})\.html$/i);
    if(m){
      const material=m[1].toLowerCase(),stem=m[2].toLowerCase();
      const patterns:Readonly<Record<string,RegExp>>={
        "arizona-eva":/^(?:arizona-eva|arizonaeva)-eva$/,
        "arizona-birko-flor":/^arizona-(?:core|iconsreinterpreted|birkoflor)-birkoflor$/,
        "arizona-birko-flor-nubuck":/^arizona-birkibuc-birkoflornubuck$/,
        "arizona-natural-leather":/^arizonabs-(?:newdressyhex|cnyprinted)-naturalleather$/,
      };
      if(!patterns[material]?.test(stem)||m[3]!=="0"&&!/^S\d{6}$/i.test(m[3]))return null;
      const names:Readonly<Record<string,string>>={"arizona-eva":"Arizona EVA","arizona-birko-flor":"Arizona Birko-Flor","arizona-birko-flor-nubuck":"Arizona Birko-Flor Nubuck","arizona-natural-leather":"Arizona Natural Leather"};
      return {hint:{name:names[material],category:"Shoes",brand:"Birkenstock"}};
    }
  }
  return null;
}
export function opaqueModelLinkHint(u:URL):OpaqueModelHint|null{
  return noSelection(u)?route(u)?.hint??null:null;
}
export function invalidOpaqueModelSelection(u:URL):boolean{
  // Retained source URLs strip fragments; they must not hide a selector.
  const page=new URL(u.href);page.hash="";
  return !!route(page)&&!noSelection(page);
}
export function opaqueModelComparisonPath(u:URL):string|null{
  return noSelection(u)?route(u)?.comparisonPath??null:null;
}
