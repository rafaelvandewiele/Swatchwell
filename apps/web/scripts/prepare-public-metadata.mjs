import { readFile,writeFile } from "node:fs/promises";
import { dirname,resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MARKETING_PATHS,renderPublicMarketingHtml } from "../src/lib/public-marketing-metadata.mjs";

const dist=resolve(dirname(fileURLToPath(import.meta.url)),"../dist");
const shell=await readFile(resolve(dist,"index.html"),"utf8");
const sitemap=await readFile(resolve(dist,"sitemap.xml"),"utf8");
for(const path of MARKETING_PATHS){
  const name=path==="/"?"index.html":path.slice(1)+".html";
  if(!sitemap.includes("<loc>https://swatchwell.app"+path+"</loc>"))throw new Error("Marketing path missing from sitemap: "+path);
  const html=renderPublicMarketingHtml(shell,path);
  await writeFile(resolve(dist,name),html,"utf8");
}
console.log("Prepared "+MARKETING_PATHS.length+" public marketing HTML entries with canonical and sharing metadata.");
