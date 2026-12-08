import { useCallback,useEffect,useState } from "react";
import { useWebPremiumResource } from "../../lib/use-web-premium-resource";
import { listStyleProfiles } from "./profile-store";
import { resolveProfile,type StyleProfile } from "./profiles";

const tables=["user_style_profiles"];
export function useStyleProfiles(accountId:string|null,enabled:boolean){
 const owner=enabled&&accountId?accountId:"";
 const loader=useCallback((current:()=>boolean):Promise<StyleProfile[]>=>owner?listStyleProfiles(owner,current):Promise.resolve([]),[owner]);
 const resource=useWebPremiumResource(owner,loader,tables);
 const [selectionState,setSelectionState]=useState<{accountId:string;value:string|null}|null>(null);
 useEffect(()=>{setSelectionState(previous=>owner&&previous?.accountId===owner?previous:null);},[owner]);
 const profiles=owner?resource.data??[]:[];
 const selection=owner&&selectionState?.accountId===owner?selectionState.value:null;
 const select=(value:string|null)=>{if(owner)setSelectionState({accountId:owner,value});};
 return {profiles,selection,select,profile:owner&&!resource.loading&&!resource.error?resolveProfile(profiles,selection):null,
   loading:Boolean(owner&&resource.loading),error:Boolean(owner&&resource.error),reload:resource.reload};
}
