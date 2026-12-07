import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {nextNativeMidnightDelay,watchNativeCalendarDay} from './native-calendar';

describe('native calendar day watching',()=>{
  beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(new Date(2026,11,7,23,59,59,900));});
  afterEach(()=>{vi.clearAllTimers();vi.restoreAllMocks();vi.useRealTimers();});

  it('publishes the new local day after midnight and continues through the next day',()=>{
    const onDay=vi.fn(),stop=watchNativeCalendarDay(onDay);
    expect(onDay).not.toHaveBeenCalled();
    vi.advanceTimersByTime(199);expect(onDay).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);expect(onDay.mock.calls).toEqual([['2026-12-08']]);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(86_400_000);expect(onDay.mock.calls).toEqual([['2026-12-08'],['2026-12-09']]);
    stop();expect(vi.getTimerCount()).toBe(0);
  });
  it('re-arms when a backward clock change leaves the first callback on the unchanged date',()=>{
    vi.setSystemTime(new Date(2026,11,7,23,59,50));
    const onDay=vi.fn(),stop=watchNativeCalendarDay(onDay);
    vi.advanceTimersByTime(5000);
    vi.setSystemTime(new Date(2026,11,7,22,59,55));
    vi.advanceTimersByTime(5100);
    expect(onDay.mock.calls).toEqual([['2026-12-07']]);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(3_599_999);expect(onDay).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);expect(onDay.mock.calls).toEqual([['2026-12-07'],['2026-12-08']]);
    stop();
  });
  it('cancels the timer and refuses a callback that was already queued before cancellation',()=>{
    const scheduled=vi.spyOn(globalThis,'setTimeout'),onDay=vi.fn();
    const stop=watchNativeCalendarDay(onDay),late=scheduled.mock.calls[0][0] as ()=>void;
    stop();stop();late();vi.advanceTimersByTime(2*86_400_000);
    expect(onDay).not.toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);
    expect(scheduled).toHaveBeenCalledTimes(1);
  });
  it('does not re-arm when the consumer cancels from inside its callback',()=>{
    let stop=()=>{};
    const onDay=vi.fn(()=>stop());
    stop=watchNativeCalendarDay(onDay);
    vi.advanceTimersByTime(200);
    expect(onDay).toHaveBeenCalledExactlyOnceWith('2026-12-08');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('local midnight boundaries',()=>{
  it('does not mutate the supplied date and rejects an invalid calendar clock',()=>{
    const now=new Date(2026,11,7,23,59,59,900),before=now.getTime();
    expect(nextNativeMidnightDelay(now)).toBe(200);
    expect(now.getTime()).toBe(before);
    expect(()=>nextNativeMidnightDelay(new Date(Number.NaN))).toThrow('calendar');
  });
  it('uses 23-hour and 25-hour local days in isolated Brussels and New York environments',async()=>{
    // Keep this Node-only test boundary local instead of adding Node modules
    // to the production React Native TypeScript environment.
    const {execFileSync}=await vi.importActual<{
      execFileSync(command:string,args:string[],options:{env:Record<string,string|undefined>;encoding:'utf8'}):string;
    }>('node:child_process');
    const cases=[
      {zone:'Europe/Brussels',dates:['2026-03-29T00:00:00','2026-10-25T00:00:00']},
      {zone:'America/New_York',dates:['2026-03-08T00:00:00','2026-11-01T00:00:00']},
    ];
    // Execute the actual exported pure function in each isolated timezone;
    // this keeps one date calculation and needs no additional module loader.
    const calculate=nextNativeMidnightDelay.toString();
    for(const {zone,dates} of cases){
      const script='const calculate='+calculate+';process.stdout.write(JSON.stringify('+JSON.stringify(dates)+'.map(value=>calculate(new Date(value)))));';
      const output=execFileSync(process.execPath,['--input-type=module','-e',script],{env:{...process.env,TZ:zone},encoding:'utf8'});
      expect(JSON.parse(output)).toEqual([23*3_600_000+100,25*3_600_000+100]);
    }
  });
});
