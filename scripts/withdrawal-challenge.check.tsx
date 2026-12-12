import {afterEach,beforeEach,describe,it,expect,vi} from "vitest";
import {createElement,act} from "react";
import type {Root} from "react-dom/client";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import WithdrawalChallenge from "../apps/web/src/features/legal/WithdrawalChallenge";

const runtime=process.env.SWATCHWELL_SESSION_TEST_RUNTIME;
if(!runtime)throw Error("Temporary jsdom runtime required");
const {JSDOM}=createRequire(resolve(runtime,"package.json"))("jsdom");
const declaration="c5dfde17-3c46-45cd-8ade-c594e6d3e360";
let dom:InstanceType<typeof JSDOM>,root:Root,container:HTMLDivElement;
let callbacks:Record<string,unknown>[],render:ReturnType<typeof vi.fn>,remove:ReturnType<typeof vi.fn>;
const onToken=vi.fn();
function trigger(index:number,key:string,...args:unknown[]){
 const callback=callbacks[index]?.[key];
 if(typeof callback!=="function")throw Error("Missing challenge callback");
 return callback(...args);
}
beforeEach(async()=>{
 dom=new JSDOM('<div id="root"></div>',{url:"https://swatchwell.test/withdraw"});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 callbacks=[];onToken.mockReset();
 render=vi.fn((_element:HTMLElement,options:Record<string,unknown>)=>{callbacks.push(options);return "widget-"+callbacks.length;});
 remove=vi.fn();
 Object.assign(dom.window,{turnstile:{render,remove}});
 container=document.getElementById("root") as HTMLDivElement;
 root=(await import("react-dom/client")).createRoot(container);
});
afterEach(async()=>{await act(async()=>root.unmount());dom.window.close();});
async function mount(id=declaration){
 await act(async()=>{root.render(createElement(WithdrawalChallenge,{siteKey:"fixture-site",id,language:"nl",onToken}));});
}
describe("withdrawal security widget lifecycle",()=>{
 it("binds the declaration and invalidates expired tokens before an explicit retry",async()=>{
   await mount();
   expect(render).toHaveBeenCalledTimes(1);expect(callbacks[0]).toMatchObject({sitekey:"fixture-site",action:"withdrawal",cData:declaration,language:"nl"});
   expect(onToken).toHaveBeenLastCalledWith(null);
   await act(async()=>{trigger(0,"callback","fixture-proof")});
   expect(onToken).toHaveBeenLastCalledWith("fixture-proof");
   await act(async()=>{trigger(0,"expired-callback")});
   expect(onToken).toHaveBeenLastCalledWith(null);
   const button=container.querySelector("button");
   expect(button?.textContent).toBe("Beveiligingscontrole opnieuw laden");
   await act(async()=>{button!.click()});
   expect(remove).toHaveBeenCalledWith("widget-1");expect(render).toHaveBeenCalledTimes(2);
   await act(async()=>{trigger(0,"callback","stale-token")});
   expect(onToken).toHaveBeenLastCalledWith(null);
   await act(async()=>{trigger(1,"callback","new-proof")});
   expect(onToken).toHaveBeenLastCalledWith("new-proof");
 });
 it("discards callbacks from a previous declaration or an unmounted widget",async()=>{
   await mount();
   const other="3ec4e19a-43aa-4122-b84d-42b519279ac1";
   await mount(other);
   expect(remove).toHaveBeenCalledWith("widget-1");
   expect(callbacks[1].cData).toBe(other);
   await act(async()=>{trigger(0,"callback","wrong-declaration")});
   expect(onToken).toHaveBeenLastCalledWith(null);
   await act(async()=>{root.render(null)});
   const count=onToken.mock.calls.length;
   await act(async()=>{trigger(1,"callback","late-proof")});
   expect(onToken).toHaveBeenCalledTimes(count);expect(remove).toHaveBeenCalledWith("widget-2");
 });
});
