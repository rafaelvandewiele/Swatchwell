// Synthetic URL shapes for host-policy unit fixtures; no remote requests.
export const scopedExtraImageFixtures:Readonly<Record<string,string>>={
  "assets.footlocker.com":"https://assets.footlocker.com/is/image/FLDM/314206535404_01?bfc=on&fmt=webp-alpha&wid=1600&hei=1600",
  "images.only.com":"https://images.only.com/15401078/5310018/002/only-onllaxyl-sstringdetailshirtwvnex-grijs.jpg?bg-color=%23f5f5f5&format=auto&key=productTile_mainImage-DESKTOP&metadata=c2p&quality=90&v=7e9b4073497c3d59a59d5c95a63422b8&width=700",
  "xcdn.next.co.uk": "https://xcdn.next.co.uk/common/items/default/default/itemimages/3_4Ratio/product/lge/F30002s7.jpg?im=Resize,width=1200",
  "lscoglobal.scene7.com": "https://lscoglobal.scene7.com/is/image/lscoglobal/MB_00501-0165_LSE_CM_D1?fit=crop,1&fmt=jpeg&op_usm=0.6,0.6,8&qlt=70&resMode=sharp2&wid=1200&hei=1600",
  "assets.vans.eu": "https://assets.vans.eu/images/t_img/c_fill,g_center,f_auto,h_2500,w_2000/v1712345678/VN000D3HY28-HERO/Old-Skool-HERO.jpg",
  "assets.timberland.eu": "https://assets.timberland.eu/images/t_img/f_auto,h_1300,e_sharpen:60,w_1300/dpr_2.0/v1712583859/TB110061713-ALT4/Boot-ALT4.png"
};
export const genericFixtureImageHost=(host:string)=>!Object.prototype.hasOwnProperty.call(scopedExtraImageFixtures,host)&&!["cdn.media.amplience.net","assets.digitalcontent.marksandspencer.app","media.mango.com"].includes(host);
