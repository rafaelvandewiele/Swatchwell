import {localNativeWearDate} from './native-wear-model';

/** Use the next local midnight, including 23/25-hour daylight-saving days.
 * A small boundary buffer avoids publishing the preceding date at midnight. */
export function nextNativeMidnightDelay(now:Date):number {
  const next=new Date(now);
  next.setDate(next.getDate()+1);next.setHours(0,0,0,100);
  const delay=next.getTime()-now.getTime();
  if(!Number.isFinite(delay))throw new Error('The local calendar date is invalid.');
  return Math.max(1,delay);
}

/** Emit at the next local midnight. Re-arm even if a clock/timezone change
 * means the callback still sees the same date; React may skip that update. */
export function watchNativeCalendarDay(onDay:(day:string)=>void):()=>void {
  let active=true,timer:ReturnType<typeof setTimeout>|null=null;
  function schedule(){
    if(!active)return;
    timer=setTimeout(()=>{
      timer=null;
      if(!active)return;
      try{onDay(localNativeWearDate());}
      finally{schedule();}
    },nextNativeMidnightDelay(new Date()));
  }
  schedule();
  return ()=>{active=false;if(timer!==null)clearTimeout(timer);timer=null;};
}
