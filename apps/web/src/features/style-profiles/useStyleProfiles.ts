import { useCallback,useEffect,useState } from "react";
import { listStyleProfiles } from "./profile-store";
import { resolveProfile,type StyleProfile } from "./profiles";
type Snapshot={accountId:string;profiles:StyleProfile[];status:"loading"|"ready"|"error"};
export function useStyleProfiles(accountId:string|null,enabled:boolean){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [selectionState,setSelectionState]=useState<{accountId:string;value:string|null}|null>(null);
 const [version,setVersion]=useState(0);
 const reload=useCallback(()=>setVersion(v=>v+1),[]);
 useEffect(()=>{
   if(!enabled||!accountId){setSnapshot(null);setSelectionState(null);return;}
   let active=true,request=0;
   async function load(){
     const current=++request;
     setSnapshot(previous=>({accountId:accountId!,profiles:previous?.accountId===accountId?previous.profiles:[],status:"loading"}));
     try{
       const profiles=await listStyleProfiles(accountId!);
       if(active&&request===current)setSnapshot({accountId:accountId!,profiles,status:"ready"});
     }catch{
       if(active&&request===current)setSnapshot({accountId:accountId!,profiles:[],status:"error"});
     }
   }
   void load();
   const focus=()=>void load();
   window.addEventListener("focus",focus);
   return()=>{active=false;request++;window.removeEventListener("focus",focus);};
 },[accountId,enabled,version]);
 const current=enabled&&accountId&&snapshot?.accountId===accountId?snapshot:null;
 const profiles=current?.profiles??[];
 const selection=selectionState?.accountId===accountId?selectionState.value:null;
 const select=(value:string|null)=>{if(enabled&&accountId)setSelectionState({accountId,value});};
 return {profiles,selection,select,profile:current?.status==="ready"?resolveProfile(profiles,selection):null,
   loading:Boolean(enabled&&accountId&&(!current||current.status==="loading")),error:current?.status==="error",reload};
}
