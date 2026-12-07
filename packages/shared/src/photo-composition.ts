// Offline/local quality screening prototype. It deliberately makes no claim
// about a person, mannequin, garment, logo or front/back view. A centred
// silhouette is not evidence that a photograph is a model-free packshot.
// Supply only already authorised pixels; no network, persistence or model.
export type PhotoComposition = {
  status:"empty"|"edge-contact"|"centred"|"uncertain";
  foregroundFraction:number|null;
  confidence:"limited"|"insufficient";
};
const uncertain:PhotoComposition=Object.freeze({
  status:"uncertain",foregroundFraction:null,confidence:"insufficient"
});
const MAX_SIDE=128;
function median(values:number[]):number{
  values.sort((a,b)=>a-b);
  return values[Math.floor(values.length/2)];
}
export function screenPhotoComposition(rgba:Uint8Array|Uint8ClampedArray,width:number,height:number):PhotoComposition{
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<16||height<16||
    width>MAX_SIDE||height>MAX_SIDE||rgba.length!==width*height*4)return uncertain;
  const border:number[]=[];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(x===0||x===width-1||y===0||y===height-1)border.push((y*width+x)*4);
  }
  // Transparent pixels are not composited against an invented background.
  if(border.some(i=>rgba[i+3]<250))return uncertain;
  const r=median(border.map(i=>rgba[i]));
  const g=median(border.map(i=>rgba[i+1]));
  const b=median(border.map(i=>rgba[i+2]));
  const different=(i:number)=>Math.max(Math.abs(rgba[i]-r),Math.abs(rgba[i+1]-g),Math.abs(rgba[i+2]-b))>38;
  if(border.filter(different).length/border.length>0.15)return uncertain;
  let count=0,minX=width,maxX=-1,minY=height,maxY=-1,edge=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4;
    if(rgba[i+3]<250)return uncertain;
    if(!different(i))continue;
    count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);
    minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    if(x<2||y<2||x>=width-2||y>=height-2)edge++;
  }
  const fraction=count/(width*height);
  if(fraction<0.015)return {status:"empty",foregroundFraction:fraction,confidence:"limited"};
  if(edge>=Math.max(3,Math.ceil(count*0.015)))return {status:"edge-contact",foregroundFraction:fraction,confidence:"limited"};
  const centreX=(minX+maxX)/(2*(width-1)),centreY=(minY+maxY)/(2*(height-1));
  if(fraction>=0.08&&fraction<=0.72&&Math.abs(centreX-0.5)<=0.15&&Math.abs(centreY-0.5)<=0.15){
    return {status:"centred",foregroundFraction:fraction,confidence:"limited"};
  }
  return {status:"uncertain",foregroundFraction:fraction,confidence:"insufficient"};
}


// Dimensions are advisory for user-owned photos. Do not reject an intentional
// small photo or claim that dimensions alone establish full original quality.
export type PhotoDimensionQuality = "low-resolution" | "adequate" | "unknown";
export function photoDimensionQuality(width:number,height:number):PhotoDimensionQuality{
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1)return "unknown";
  return Math.min(width,height)<600||Math.max(width,height)<1000?"low-resolution":"adequate";
}
