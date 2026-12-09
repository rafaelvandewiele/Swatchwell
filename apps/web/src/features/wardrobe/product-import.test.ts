import {afterEach,describe,expect,it,vi} from "vitest";
import {importWardrobeProduct} from "./product-import";

const {invoke}=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock("../../lib/supabase",()=>({supabase:{functions:{invoke}}}));
const product={name:"Blue shirt",brand:"Sample",category:"Shirts",colors:["#AABBCC"],sourceUrl:"https://www.brooklyn.be/products/shirt",image:{contentType:"image/jpeg",base64:"/9j/AQI="},photoStatus:"imported",photoDimensions:{width:1200,height:1800}};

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

describe("web import response identity and release scope",()=>{
  const requested="https://www.brooklyn.be/products/shirt?color=blue";
  const canonical="https://brooklyn.be/products/shirt/?color=blue";
  it.each([canonical.replace("blue","red"),canonical+"&variant=other",canonical+"&token=private","https://www.zalando.be/example-qs122d0j2-k11.html"])("rejects a different or unsafe response source before decoding (%s)",async(sourceUrl)=>{
    invoke.mockResolvedValue({data:{...product,sourceUrl},error:null});
    const constructor=vi.fn();
    vi.stubGlobal("Image",constructor);
    await expect(importWardrobeProduct(requested)).rejects.toThrow("not_a_product");
    expect(constructor).not.toHaveBeenCalled();
  });
  it("accepts an exact active source alias",async()=>{
    invoke.mockResolvedValue({data:{...product,sourceUrl:canonical},error:null});
    vi.stubGlobal("Image",fakeImage(1200,1800));
    const result=await importWardrobeProduct(requested);
    expect(result.sourceUrl).toBe(canonical);
    expect(result.photoStatus).toBe("imported");
  });
  it.each(["https://www.zalando.be/example-qs122d0j2-k11.html","https://www.riverwoods.net/shirt","https://www.pullandbear.com/gb/high-neck-jumper-l03558305?colorId=070","https://www.lacoste.com/shirt","https://example.com/shirt"])("never invokes automatic import for a paused or unknown shop (%s)",async(url)=>{
    await expect(importWardrobeProduct(url)).rejects.toThrow("unsupported_retailer");
    expect(invoke).not.toHaveBeenCalled();
  });
});
