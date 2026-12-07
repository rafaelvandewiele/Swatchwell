import {describe,it,expect} from "vitest";
import {screenPhotoComposition,photoDimensionQuality} from "./photo-composition";

// All pixels are generated here. No photos, downloaded datasets or faces.
function raster(draw:(x:number,y:number)=>[number,number,number,number]){
  const pixels=new Uint8ClampedArray(64*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++)pixels.set(draw(x,y),(y*64+x)*4);
  return pixels;
}
const bg:[number,number,number,number]=[240,240,240,255];
const fg:[number,number,number,number]=[24,50,80,255];
describe("local photo composition screening",()=>{
  it("recognises an empty synthetic raster",()=>{
    expect(screenPhotoComposition(raster(()=>bg),64,64)).toMatchObject({status:"empty",foregroundFraction:0});
  });
  it("reports a centred silhouette but never claims it is a garment or model-free",()=>{
    const shirt=raster((x,y)=>((x>=20&&x<=43&&y>=10&&y<=53)||(x>=12&&x<=51&&y>=12&&y<=23))?fg:bg);
    const personLike=raster((x,y)=>((x>=27&&x<=36&&y>=7&&y<=16)||(x>=20&&x<=43&&y>=17&&y<=39)||(x>=24&&x<=39&&y>=40&&y<=56))?fg:bg);
    for(const image of [shirt,personLike]){
      const result=screenPhotoComposition(image,64,64);
      expect(result.status).toBe("centred");
      expect(result.confidence).toBe("limited");
      expect(result).not.toHaveProperty("modelFree");
    }
  });
  it("flags substantial foreground at a frame edge",()=>{
    const crop=raster((x,y)=>x>=25&&x<=39&&y<40?fg:bg);
    expect(screenPhotoComposition(crop,64,64).status).toBe("edge-contact");
  });
  it("does not guess at textured, transparent or unbounded inputs",()=>{
    expect(screenPhotoComposition(raster((x,y)=>(x+y)%2?bg:fg),64,64).status).toBe("uncertain");
    expect(screenPhotoComposition(raster(()=>[240,240,240,0]),64,64).status).toBe("uncertain");
    expect(screenPhotoComposition(new Uint8Array(4),10000,10000).status).toBe("uncertain");
  });
});


describe("local dimension advice",()=>{
  it("uses both sides, independent of orientation",()=>{
    expect(photoDimensionQuality(600,1000)).toBe("adequate");
    expect(photoDimensionQuality(1000,600)).toBe("adequate");
    expect(photoDimensionQuality(599,2000)).toBe("low-resolution");
    expect(photoDimensionQuality(900,999)).toBe("low-resolution");
  });
  it("does not claim unknown dimensions are adequate",()=>{
    for(const value of [0,-1,NaN,Infinity,1.5,Number.MAX_SAFE_INTEGER+1])
      expect(photoDimensionQuality(value,1200)).toBe("unknown");
  });
});
