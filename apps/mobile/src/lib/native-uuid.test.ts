import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
vi.mock('expo-crypto',()=>({randomUUID:vi.fn()}));
import {randomUUID} from 'expo-crypto';
import {secureNativeId,secureWearEntryId} from './native-uuid';

const random=vi.mocked(randomUUID);
beforeEach(()=>vi.resetAllMocks());
afterEach(()=>vi.unstubAllGlobals());
describe('native secure identifiers',()=>{
  it('uses the Expo provider without a browser crypto global',()=>{
    vi.stubGlobal('crypto',undefined);
    random.mockReturnValue('5c356168-41c5-4121-b844-9e1393df4f4f');
    expect(secureNativeId()).toBe('5c356168-41c5-4121-b844-9e1393df4f4f');
    expect(random).toHaveBeenCalledTimes(1);
  });
  it('keeps existing wear identifiers on the same native provider',()=>{
    random.mockReturnValue('5c356168-41c5-4121-b844-9e1393df4f4f');
    expect(secureWearEntryId()).toBe('5c356168-41c5-4121-b844-9e1393df4f4f');
    expect(random).toHaveBeenCalledTimes(1);
  });
  it('rejects invalid identifiers and never falls back to browser crypto',()=>{
    const browser=vi.fn().mockReturnValue('5c356168-41c5-4121-b844-9e1393df4f4f');
    vi.stubGlobal('crypto',{randomUUID:browser});
    for(const value of ['', 'not-a-uuid','5c356168-41c5-1121-b844-9e1393df4f4f']){
      random.mockReturnValue(value);expect(()=>secureNativeId()).toThrow('Secure identifiers');
    }
    random.mockImplementation(()=>{throw new Error('Module unavailable');});
    expect(()=>secureNativeId()).toThrow('Module unavailable');
    expect(browser).not.toHaveBeenCalled();
  });
});
