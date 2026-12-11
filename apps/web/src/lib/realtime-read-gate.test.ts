import {afterEach,describe,expect,it,vi} from 'vitest';
import {createRealtimeReadGate} from './realtime-read-gate';
afterEach(()=>vi.useRealTimers());

describe('initial realtime read coordination',()=>{
  it('releases the first read without scheduling a second one on normal join',async()=>{
    vi.useFakeTimers();
    const gate=createRealtimeReadGate();
    const read=vi.fn();
    const first=gate.wait().then(read);
    expect(read).not.toHaveBeenCalled();
    gate.subscribed();
    await first;
    expect(read).toHaveBeenCalledTimes(1);
    await gate.wait();
    expect(vi.getTimerCount()).toBe(0);
    gate.subscribed(); // reconnect does not produce a reload command
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('does not delay already connected views or wait indefinitely',async()=>{
    vi.useFakeTimers();
    const connected=createRealtimeReadGate();
    connected.subscribed();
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
    slow.subscribed();
    expect(read).toHaveBeenCalledTimes(1);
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
    gate.subscribed();
    expect(vi.getTimerCount()).toBe(0);
  });
});

