import {afterEach,describe,expect,it,vi} from 'vitest';
import {createRealtimeReadGate,createForegroundRefreshGate} from './realtime-read-gate';
afterEach(()=>vi.useRealTimers());

describe('initial realtime read coordination',()=>{
  it('releases the first read without scheduling a second one on normal join',async()=>{
    vi.useFakeTimers();
    const gate=createRealtimeReadGate();
    const read=vi.fn();
    const first=gate.wait().then(read);
    expect(read).not.toHaveBeenCalled();
    expect(gate.subscribed()).toBe(false);
    await first;
    expect(read).toHaveBeenCalledTimes(1);
    await gate.wait();
    expect(vi.getTimerCount()).toBe(0);
    expect(gate.subscribed()).toBe(true); // actual rejoin catches up
  });
  it('does not delay already connected views or wait indefinitely',async()=>{
    vi.useFakeTimers();
    const connected=createRealtimeReadGate();
    expect(connected.subscribed()).toBe(false);
    await connected.wait();
    expect(vi.getTimerCount()).toBe(0);
    const slow=createRealtimeReadGate(700);
    const read=vi.fn();
    const pending=slow.wait().then(read);
    await vi.advanceTimersByTimeAsync(699);
    expect(read).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(read).toHaveBeenCalledTimes(1);
    expect(slow.subscribed()).toBe(true);
    await slow.wait();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('shares the initial deadline and settles waiters on scope disposal',async()=>{
    vi.useFakeTimers();
    const gate=createRealtimeReadGate();
    const a=gate.wait(),b=gate.wait();
    expect(a).toBe(b);
    expect(vi.getTimerCount()).toBe(1);
    gate.dispose();
    await Promise.all([a,b]);
    expect(vi.getTimerCount()).toBe(0);
    expect(gate.subscribed()).toBe(false);
  });
});

describe('foreground refresh',()=>{
  it('ignores initial focus and coalesces visibility/focus on actual return',()=>{
    const gate=createForegroundRefreshGate();
    expect(gate.enter()).toBe(false);
    gate.leave();gate.leave();
    expect(gate.enter()).toBe(true);
    expect(gate.enter()).toBe(false);
    expect(createForegroundRefreshGate(true).enter()).toBe(true);
  });
});
