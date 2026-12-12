import {afterEach,describe,expect,it,vi} from "vitest";
import {importWardrobeProduct} from "./product-import";

const {invoke}=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock("../../lib/supabase",()=>({supabase:{functions:{invoke}}}));
const product={name:"Blue shirt",brand:"Sample",category:"Shirts",colors:["#AABBCC"],sourceUrl:"https://www.brooklyn.be/products/fixture-shirt",image:{contentType:"image/jpeg",base64:"/9j/AQI="},photoStatus:"imported",photoDimensions:{width:1200,height:1800}};

function fakeImage(width:number,height:number,failed=false){
  return class {
    naturalWidth=width;naturalHeight=height;
    onload:(()=>void)|null=null;
    onerror:(()=>void)|null=null;
    set src(value:string){if(value)queueMicrotask(()=>failed?this.onerror?.():this.onload?.());}
  };
}
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();invoke.mockReset();});
describe("web import photo decoding",()=>{
  it("refuses a paused shop before calling the backend",async()=>{
    await expect(importWardrobeProduct("https://www.zalando.be/example.html")).rejects.toThrow("unsupported_retailer");
    expect(invoke).not.toHaveBeenCalled();
  });
  it("keeps the original validated file and reports decoded dimensions",async()=>{
    invoke.mockResolvedValue({data:product,error:null});
    vi.stubGlobal("Image",fakeImage(1200,1800));
    const revoke=vi.spyOn(URL,"revokeObjectURL");
    const result=await importWardrobeProduct(product.sourceUrl);
    expect(result.image).toBeInstanceOf(File);
    expect(result.image?.type).toBe("image/jpeg");
    expect(result).toMatchObject({photoStatus:"imported",photoDimensions:{width:1200,height:1800}});
    expect(revoke).toHaveBeenCalledTimes(1);
  });
  it.each([[40,40,false],[1200,1800,true],[12000,12000,false]] as const)("keeps product details but rejects invalid decoded images (%i×%i)",async(width,height,failed)=>{
    invoke.mockResolvedValue({data:product,error:null});
    vi.stubGlobal("Image",fakeImage(width,height,failed));
    const result=await importWardrobeProduct(product.sourceUrl);
    expect(result).toMatchObject({name:"Blue shirt",colors:["#AABBCC"],image:null,photoStatus:"quality_rejected"});
    expect(result.photoDimensions).toBeUndefined();
  });
  it("does not decode when the backend returns only product details",async()=>{
    invoke.mockResolvedValue({data:{...product,image:null,photoStatus:"restricted"},error:null});
    const constructor=vi.fn();
    vi.stubGlobal("Image",constructor);
    expect(await importWardrobeProduct(product.sourceUrl)).toMatchObject({image:null,photoStatus:"restricted"});
    expect(constructor).not.toHaveBeenCalled();
  });
});
