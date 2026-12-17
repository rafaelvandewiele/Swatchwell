// Synthetic URL shapes for host-policy unit fixtures; no remote requests.
export const scopedExtraImageFixtures:Readonly<Record<string,string>>={
  "cdn.sarenza.cloud":"https://cdn.sarenza.cloud/_img/productsv4/0000226179/0000226179_596890_09.jpg",
  "imageseu.lee.com":"https://imageseu.lee.com/is/image/EULee/112118455_1?%24PDP24-XXLARGE%24=&fit=crop",
  "imageseu.wrangler.com":"https://imageseu.wrangler.com/is/image/EUWrangler/112386860_1?%24PDP24-XXLARGE%24=&fit=crop",
  "image1.lacoste.com":"https://image1.lacoste.com/dw/image/v2/AAQM_PRD/on/demandware.static/Sites-BE-Site/Sites-master/nl_BE/dwc4521a78/L1212_59X_20.jpg?impolicy=pctp&imwidth=320",
  "assets.thenorthface.eu":"https://assets.thenorthface.eu/images/t_img/c_fill,f_auto,h_2500,e_sharpen:60,w_2000/v1751996223/NF0A3C8DRH1-HERO/Nuptse-Jacket-HERO.jpg",
  "media.columbia.com":"https://media.columbia.com/i/columbia/2071215_013_f_om?fmt=auto&h=806&w=768",
  "assets.footlocker.com":"https://assets.footlocker.com/is/image/FLDM/314206535404_01?bfc=on&fmt=webp-alpha&wid=1600&hei=1600",
  "images.only.com":"https://images.only.com/15401078/5310018/002/only-onllaxyl-sstringdetailshirtwvnex-grijs.jpg?bg-color=%23f5f5f5&format=auto&key=productTile_mainImage-DESKTOP&metadata=c2p&quality=90&v=7e9b4073497c3d59a59d5c95a63422b8&width=700",
  "xcdn.next.co.uk": "https://xcdn.next.co.uk/common/items/default/default/itemimages/3_4Ratio/product/lge/F30002s7.jpg?im=Resize,width=1200",
  "lscoglobal.scene7.com": "https://lscoglobal.scene7.com/is/image/lscoglobal/MB_00501-0165_LSE_CM_D1?fit=crop,1&fmt=jpeg&op_usm=0.6,0.6,8&qlt=70&resMode=sharp2&wid=1200&hei=1600",
  "assets.vans.eu": "https://assets.vans.eu/images/t_img/c_fill,g_center,f_auto,h_2500,w_2000/v1712345678/VN000D3HY28-HERO/Old-Skool-HERO.jpg",
  "assets.timberland.eu": "https://assets.timberland.eu/images/t_img/f_auto,h_1300,e_sharpen:60,w_1300/dpr_2.0/v1712583859/TB110061713-ALT4/Boot-ALT4.png"
};
export const genericFixtureImageHost=(host:string)=>!Object.prototype.hasOwnProperty.call(scopedExtraImageFixtures,host)&&!["cdn.media.amplience.net","assets.digitalcontent.marksandspencer.app","media.mango.com"].includes(host);

// Amplience is a multi-tenant host; one host fixture cannot represent both retailers.
export function scopedExtraImageFixture(host:string,retailer:string):string|undefined{
  if(host==="cdn.media.amplience.net"&&retailer==="clarks")return "https://cdn.media.amplience.net/i/clarks/26188312_GW_4?fmt=auto&img404=imageNotFound&qlt=75&w=2088";
  if(host==="cdn.media.amplience.net"&&retailer==="primark")return "https://cdn.media.amplience.net/i/primark/991183046804_05";
  return scopedExtraImageFixtures[host];
}
