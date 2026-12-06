import { describe, expect, it } from "vitest";
import { inspectPhoto, imageResolution, imageUrlUsable, prepareImageUrl } from "./image-quality";
import { jpegFixture, pngFixture, webpFixture, smallJpeg, smallPng, smallWebp } from "./image-fixtures";
describe("actual downloaded photo dimensions",()=>{
  it.each([["image/jpeg",jpegFixture,smallJpeg],["image/png",pngFixture,smallPng],["image/webp",webpFixture,smallWebp]] as const)("accepts a real 400x500 %s, rejects 20x25 and truncated data",(mime,large,small)=>{
    expect(inspectPhoto(large(),mime)).toEqual({width:400,height:500});
    expect(inspectPhoto(small(),mime)).toBeNull();
    expect(inspectPhoto(large().slice(0,20),mime)).toBeNull();
  });
  it("rejects fake JPEG magic bytes, implausibly large dimensions and extreme compression",()=>{
    expect(inspectPhoto(Uint8Array.from([255,216,255,1,2]),"image/jpeg")).toBeNull();
    const huge=jpegFixture(),sof=huge.findIndex((v,i)=>v===255&&huge[i+1]===0xc0);
    huge[sof+5]=0x27;huge[sof+6]=0x10;
    expect(inspectPhoto(huge,"image/jpeg")).toBeNull();
    const extreme=jpegFixture(),dqt=extreme.findIndex((v,i)=>v===255&&extreme[i+1]===0xdb);
    extreme.fill(255,dqt+5,dqt+69);
    expect(inspectPhoto(extreme,"image/jpeg")).toBeNull();
  });
  it("does not mistake the longer edge of a strip for useful resolution",()=>{
    const u=new URL("https://www.charlestyrwhitt.com/a.jpg?sw=20&sh=1200");
    expect(imageResolution(u)).toBe(20);expect(imageUrlUsable(u)).toBe(false);
  });
  it("upgrades only an existing uncropped Demandware image, preserving identity",()=>{
    const raw=new URL("https://www.charlestyrwhitt.com/dw/image/v2/AAWJ_PRD/on/demandware.static/-/Sites-ctshirts-master/default/dw123/KNJ/KNJ0432OLV/KNJ0432OLV_FRONT_02.jpg?sw=20&sh=25&q=1&sfrm=jpg");
    const improved=prepareImageUrl(raw)!;
    expect(improved.origin+improved.pathname).toBe(raw.origin+raw.pathname);
    expect(improved.searchParams.get("sw")).toBe("1000");
    expect(improved.searchParams.get("q")).toBe("85");
    expect(improved.searchParams.get("sfrm")).toBe("jpg");
    expect(improved.searchParams.has("sh")).toBe(false);
    expect(raw.searchParams.get("q")).toBe("1");
    const cropped=new URL(raw);cropped.searchParams.set("cw","20");
    expect(prepareImageUrl(cropped)).toBeNull();
    const signed=new URL(raw);signed.searchParams.set("signature","x");
    expect(prepareImageUrl(signed)).toBeNull();
  });
  it("rejects explicitly blurred or tiny generic URLs without inventing a larger variant",()=>{
    for(const url of ["https://cdn.shopify.com/a.jpg?width=20","https://cdn.shopify.com/a.jpg?blur=20","https://cdn.shopify.com/a.jpg?quality=1"])expect(prepareImageUrl(new URL(url))).toBeNull();
    expect(prepareImageUrl(new URL("https://cdn.shopify.com/a.jpg?width=800&view=1"))?.href).toBe("https://cdn.shopify.com/a.jpg?width=800&view=1");
  });
});
