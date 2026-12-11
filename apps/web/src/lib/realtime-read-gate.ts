/**
 * Coordinate the initial authoritative read with the first realtime join.
 * A join acknowledgement is not a data change. A late initial connection
 * or a later rejoin DOES require catch-up because a change may have been
 * missed while offline. Never wait indefinitely for an optional socket.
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
    subscribed():boolean{
      if(disposed)return false;
      const needsCatchUp=joined||fallback;
      joined=true;settle();
      return needsCatchUp;
    },
    dispose(){disposed=true;settle();},
  };
}

/** Initial browser focus is not a return from another tab/window. */
export function createForegroundRefreshGate(initiallyAway=false){
  let away=initiallyAway;
  return {
    leave(){away=true;},
    enter(){if(!away)return false;away=false;return true;},
  };
}
