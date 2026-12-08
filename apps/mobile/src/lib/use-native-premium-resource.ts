import {useCallback,useEffect,useRef,useState} from 'react';
import {useNativeAccount} from './native-account';
import {useNativeStyleRefresh} from './use-native-style-refresh';

type Loader<T>=(current:()=>boolean)=>Promise<T>;
type Scope<T>={key:string;active:boolean;generation:number;reading:boolean;writing:boolean;pending:boolean;snapshot:T|null;load:()=>Promise<boolean>};
interface Visible<T>{key:string;data:T|null;loading:boolean;busy:boolean;error:boolean;notice:string}

/** Every action uses the exact rendered resource and account/week scope.
 * Refreshes coalesce while a mutation is running; no optimistic writes,
 * automatic mutation retries, or stale data copied into another account. */
export function useNativePremiumResource<T>(accountId:string,key:string,loader:Loader<T>,tables:readonly string[]){
  const scopeRef=useRef<Scope<T>|null>(null);
  const {isCurrentAccount}=useNativeAccount();
  const scopeKey=accountId+':'+key;
  const [visible,setVisible]=useState<Visible<T>>({key:scopeKey,data:null,loading:true,busy:false,error:false,notice:''});
  useEffect(()=>{
    const scope:Scope<T>={key:scopeKey,active:true,generation:0,reading:false,writing:false,pending:false,snapshot:null,load:async()=>false};
    scopeRef.current=scope;
    const valid=()=>scope.active&&scopeRef.current===scope&&isCurrentAccount(accountId);
    setVisible({key:scopeKey,data:null,loading:true,busy:false,error:false,notice:''});
    scope.load=async()=>{
      if(!valid())return false;
      if(scope.writing||scope.reading){scope.pending=true;return false;}
      scope.reading=true;scope.pending=false;
      const version=++scope.generation;
      const current=()=>valid()&&version===scope.generation;
      setVisible(previous=>previous.key===scopeKey?{...previous,loading:true,error:false}:previous);
      let success=false;
      try{
        const data=await loader(current);
        if(!current())return false;
        scope.snapshot=data;success=true;
        setVisible(previous=>previous.key===scopeKey?{...previous,data,error:false}:previous);
      }catch{
        if(current()){scope.snapshot=null;setVisible(previous=>previous.key===scopeKey?{...previous,data:null,error:true}:previous);}
      }finally{
        scope.reading=false;
        if(current()){
          setVisible(previous=>previous.key===scopeKey?{...previous,loading:false}:previous);
          if(scope.pending&&!scope.writing)void scope.load();
        }
      }
      return success;
    };
    void scope.load();
    return()=>{scope.active=false;scope.generation++;scope.snapshot=null;if(scopeRef.current===scope)scopeRef.current=null;};
  },[scopeKey,accountId,loader,isCurrentAccount]);

  const reload=useCallback(async()=>{const scope=scopeRef.current;if(scope?.key===scopeKey)await scope.load();},[scopeKey]);
  const view=visible.key===scopeKey&&isCurrentAccount(accountId)?visible:null;
  useNativeStyleRefresh(accountId,reload,Boolean(view?.loading||view?.busy),tables);
  async function mutate(action:(snapshot:T,current:()=>boolean)=>Promise<string|void>){
    const scope=scopeRef.current,snapshot=view?.data;
    if(!scope||scope.key!==scopeKey||!scope.active||!snapshot||scope.snapshot!==snapshot||scope.writing||scope.reading||view?.error||!isCurrentAccount(accountId))return false;
    scope.writing=true;scope.pending=false;
    const version=++scope.generation;
    const current=()=>scope.active&&scopeRef.current===scope&&scope.generation===version&&isCurrentAccount(accountId);
    setVisible(previous=>previous.key===scopeKey?{...previous,busy:true,notice:''}:previous);
    let ok=false,message='';
    try{message=await action(snapshot,current)??'';ok=current();}
    catch{message='The change could not be confirmed. Review the refreshed data before trying again.';}
    finally{
      scope.writing=false;
      if(current()){
        // Invalidate the write snapshot even on a network failure. The server
        // may have committed; never replay the command with a newer version.
        scope.snapshot=null;
        const refreshed=await scope.load();
        if(scope.active&&scopeRef.current===scope&&isCurrentAccount(accountId)){
          setVisible(previous=>previous.key===scopeKey?{...previous,busy:false,notice:refreshed?message:(message||'Could not reload the latest data. Retry before editing.')}:previous);
        }
      }
    }
    return ok;
  }
  return {data:view?.data??null,loading:view?.loading??true,busy:view?.busy??false,error:view?.error??false,notice:view?.notice??'',reload,mutate};
}
