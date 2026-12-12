import {useCallback,useEffect,useRef,useState} from 'react';
import {useStyleDataRefresh} from './use-style-data-refresh';
import {waitForStyleDataConnection} from './style-data-connection';

type Loader<T>=(current:()=>boolean)=>Promise<T>;
type Scope<T>={owner:string;active:boolean;generation:number;reading:boolean;writing:boolean;pending:boolean;snapshot:T|null;load:()=>Promise<boolean>};
interface Visible<T>{owner:string;data:T|null;loading:boolean;busy:boolean;error:boolean;mutationFailed:boolean}
const empty=<T,>(owner:string):Visible<T>=>({owner,data:null,loading:true,busy:false,error:false,mutationFailed:false});

/** Serialize refreshes and explicit writes. Render only the matching owner's
 * snapshot; refresh after every mutation, including uncertain responses.
 * Never repeat a mutation or silently promote a stale version. */
export function useWebPremiumResource<T>(accountId:string,loader:Loader<T>,extraTables:readonly string[]=[]){
  const scopeRef=useRef<Scope<T>|null>(null);
  const [visible,setVisible]=useState<Visible<T>>(()=>empty(accountId));
  useEffect(()=>{
    const scope:Scope<T>={owner:accountId,active:true,generation:0,reading:false,writing:false,pending:false,snapshot:null,load:async()=>false};
    scopeRef.current=scope;
    const valid=()=>scope.active&&scopeRef.current===scope;
    const update=(patch:Partial<Visible<T>>)=>{if(valid())setVisible(previous=>previous.owner===accountId?{...previous,...patch}:previous);};
    setVisible(empty(accountId));
    scope.load=async()=>{
      if(!valid())return false;
      if(scope.writing||scope.reading){scope.pending=true;return false;}
      scope.reading=true;scope.pending=false;
      const version=++scope.generation;
      const current=()=>valid()&&version===scope.generation;
      update({loading:true,error:false});
      let success=false;
      try{
        await waitForStyleDataConnection(accountId);
        if(!current())return false;
        const data=await loader(current);
        if(!current())return false;
        scope.snapshot=data;success=true;update({data,error:false});
      }catch{
        if(current()){scope.snapshot=null;update({data:null,error:true});}
      }finally{
        scope.reading=false;
        if(current()){
          update({loading:false});
          if(scope.pending&&!scope.writing)void scope.load();
        }
      }
      return success;
    };
    void scope.load();
    return()=>{scope.active=false;scope.generation++;scope.snapshot=null;if(scopeRef.current===scope)scopeRef.current=null;};
  },[accountId,loader]);

  const reload=useCallback(async()=>{const scope=scopeRef.current;if(scope?.owner===accountId)await scope.load();},[accountId]);
  const view=visible.owner===accountId?visible:null;
  useStyleDataRefresh(accountId,reload,Boolean(view?.loading||view?.busy),extraTables);
  async function mutate(action:(snapshot:T,current:()=>boolean)=>Promise<void>):Promise<boolean>{
    const scope=scopeRef.current,snapshot=view?.data;
    if(!scope||scope.owner!==accountId||!scope.active||!snapshot||scope.snapshot!==snapshot||scope.writing||scope.reading||view?.error)return false;
    scope.writing=true;scope.pending=false;
    const version=++scope.generation;
    const valid=()=>scope.active&&scopeRef.current===scope;
    const current=()=>valid()&&scope.generation===version;
    const update=(patch:Partial<Visible<T>>)=>{if(valid())setVisible(previous=>previous.owner===accountId?{...previous,...patch}:previous);};
    update({busy:true,mutationFailed:false});
    let ok=false;
    try{await action(snapshot,current);ok=current();}
    catch{if(current())update({mutationFailed:true});}
    finally{
      scope.writing=false;
      if(current()){
        scope.snapshot=null;
        await scope.load();
        update({busy:false});
      }
    }
    return ok&&valid();
  }
  return {data:view?.data??null,loading:view?.loading??true,busy:view?.busy??false,error:view?.error??false,
    mutationFailed:view?.mutationFailed??false,reload,mutate};
}
