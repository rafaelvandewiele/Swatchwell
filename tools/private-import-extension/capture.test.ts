import {afterEach,beforeEach,describe,it,expect,vi} from "vitest";
import {copyOpenedPhoto} from "./capture.js";
const page="https://www.charlestyrwhitt.com/eu/shirt.html";
const photo="https://www.charlestyrwhitt.com/front.jpg";
const other="https://www.charlestyrwhitt.com/other.jpg";
class FakeImage {
  currentSrc=photo;
  getAttribute(key:string){return key==="src"?photo:null;}
}
function pageEnvironment(reserved=false){
  const window:{top?:unknown}={};window.top=window;
  vi.stubGlobal("window",window);
  vi.stubGlobal("location",new URL(page));
  vi.stubGlobal("HTMLImageElement",FakeImage);
  vi.stubGlobal("document",{querySelectorAll:(selector:string)=>selector.startsWith("meta")?(reserved?[{getAttribute:(key:string)=>key==="content"?"noimageai":"robots"}]:[]):[new FakeImage()]});
}
const fetcher=vi.fn<typeof fetch>();
function rasterResponse(headers:Record<string,string>={},body:Uint8Array=new Uint8Array([1,2,3])){
  const response=new Response(body,{status:200,headers:{"content-type":"image/jpeg",...headers}});
  Object.defineProperty(response,"url",{value:photo});
  return response;
}
beforeEach(()=>{fetcher.mockReset();vi.stubGlobal("fetch",fetcher);pageEnvironment();});
afterEach(()=>vi.unstubAllGlobals());
describe("explicit browser photo copying, synthetic DOM and responses",()=>{
  it("requests only the selected published URL with ordinary CORS, no credentials or redirects",async()=>{
    fetcher.mockResolvedValueOnce(rasterResponse());
    expect(await copyOpenedPhoto(page,photo)).toEqual({contentType:"image/jpeg",base64:"AQID"});
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(photo,expect.objectContaining({credentials:"omit",mode:"cors",redirect:"error",referrerPolicy:"no-referrer"}));
  });
  it("never contacts an unpublished photo, changed page, or restricted page",async()=>{
    expect(await copyOpenedPhoto(page,other)).toBeNull();
    expect(await copyOpenedPhoto(page+"?variant=red",photo)).toBeNull();
    pageEnvironment(true);
    expect(await copyOpenedPhoto(page,photo)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("honours exposed restriction headers and byte caps, without fallback requests",async()=>{
    for(const headers of [{"tdm-reservation":"1"},{"x-robots-tag":"noarchive"},{"content-length":"2000001"},{"content-type":"image/svg+xml"}]){
      fetcher.mockResolvedValueOnce(rasterResponse(headers));
      expect(await copyOpenedPhoto(page,photo)).toBeNull();
    }
    fetcher.mockResolvedValueOnce(rasterResponse({},new Uint8Array(2_000_001)));
    expect(await copyOpenedPhoto(page,photo)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(5);
  });
  it("does not retry after CORS refusal or redirect",async()=>{
    fetcher.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(copyOpenedPhoto(page,photo)).rejects.toThrow("Failed to fetch");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
