/**
 * Coordinate the initial authoritative read with the first realtime join.
 * A join acknowledgement is not a data change. Initial reads use a short
 * deadline; joining/rejoining never implicitly invalidates a loaded view.
 * Missed updates during a disconnect are recovered on explicit refresh or
 * feature entry. Never wait indefinitely for an optional socket.
 */
export function createRealtimeReadGate(timeoutMs=700){
  let joined=false, fallback=false, disposed=false;
  let timer:ReturnType<typeof setTimeout>|undefined;
  let waiting:Promise<void>|undefined;
  let resolve: (()=>void)|undefined;
  function settle(){
    if(timer!==undefined){clearTimeout(timer);timer=undefined;}
    const done=resolve;resolve=undefined;done?.();
  }
  return {
    wait():Promise<void>{
      if(joined||fallback||disposed)return Promise.resolve();
      if(!waiting)waiting=new Promise<void>(done=>{
        resolve=done;
        timer=setTimeout(()=>{fallback=true;settle();},timeoutMs);
      });
      return waiting;
    },
    subscribed():void{
      if(disposed)return;
      joined=true;settle();
    },
    dispose(){disposed=true;settle();},
  };
}

