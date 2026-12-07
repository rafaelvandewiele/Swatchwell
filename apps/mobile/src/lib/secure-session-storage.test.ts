import {describe,it,expect,vi} from 'vitest';
import {createSecureSessionStorage,type SessionStore,type SessionCipher} from './secure-session-storage';

const name='sb-example-auth-token';
const encryptedName='swatchwell.auth.secure.v1.'+name;
function fixture(){
  function memory(){
    const values=new Map<string,string>();
    const store:SessionStore={
      getItem:vi.fn(async key=>values.get(key)??null),
      setItem:vi.fn(async(key,value)=>{values.set(key,value);}),
      removeItem:vi.fn(async key=>{values.delete(key);}),
    };
    return {values,store};
  }
  const data=memory(),keys=memory();
  // An opaque test double, not the encryption implementation. Tests cover
  // storage orchestration and failures; native Crypto is tested on devices.
  let serial=0;
  const sealed=new Map<string,{value:string,key:string,context:string}>();
  const cipher:SessionCipher={
    generateKey:vi.fn(async()=> 'key-'+(++serial)),
    seal:vi.fn(async(value,key,context)=>{
      const token='sealed-'+(++serial);
      sealed.set(token,{value,key,context});return token;
    }),
    open:vi.fn(async(value,key,context)=>{
      const record=sealed.get(value);
      if(!record||record.key!==key||record.context!==context)throw new Error('Authentication failed.');
      return record.value;
    }),
  };
  return {data,keys,cipher,storage:createSecureSessionStorage(data.store,keys.store,cipher)};
}
describe('secure native session storage',()=>{
  it('stores only ciphertext outside the key store, including large Unicode sessions',async()=>{
    const {storage,data,keys,cipher}=fixture();
    const session=JSON.stringify({token:'private-token',metadata:'é 🌿'.repeat(2500)});
    await storage.setItem(name,session);
    expect(data.values.get(name)).toBeUndefined();
    expect(data.values.get(encryptedName)).toMatch(/^sealed-/);
    expect(keys.values.get(encryptedName)).toMatch(/^key-/);
    expect(await storage.getItem(name)).toBe(session);
    await storage.setItem(name,'next-token');
    expect(cipher.generateKey).toHaveBeenCalledTimes(1);
    expect(await storage.getItem(name)).toBe('next-token');
  });
  it('drops old plaintext without reading it or touching unrelated data',async()=>{
    const {storage,data}=fixture();
    data.values.set(name,'old-token');
    data.values.set('wardrobe-preference','keep');
    expect(await storage.getItem(name)).toBeNull();
    expect(data.values.has(name)).toBe(false);
    expect(data.store.getItem).not.toHaveBeenCalledWith(name);
    expect(data.values.get('wardrobe-preference')).toBe('keep');
  });
  it('protects PKCE verifier independently and prevents key/ciphertext substitution',async()=>{
    const {storage,data,keys}=fixture();
    const verifier=name+'-code-verifier';
    await storage.setItem(name,'session');
    await storage.setItem(verifier,'pkce');
    const other='swatchwell.auth.secure.v1.'+verifier;
    expect(await storage.getItem(verifier)).toBe('pkce');
    expect(keys.values.get(encryptedName)).not.toBe(keys.values.get(other));
    data.values.set(encryptedName,data.values.get(other)!);
    await expect(storage.getItem(name)).rejects.toThrow('Authentication failed.');
  });
  it('removes ciphertext restored without its device key',async()=>{
    const {storage,data,keys}=fixture();
    await storage.setItem(name,'session');
    keys.values.delete(encryptedName);
    expect(await storage.getItem(name)).toBeNull();
    expect(data.values.has(encryptedName)).toBe(false);
    await storage.setItem(name,'fresh');
    expect(await storage.getItem(name)).toBe('fresh');
  });
  it('never falls back to plaintext if the secure key backend fails',async()=>{
    const {storage,data,keys}=fixture();
    vi.mocked(keys.store.setItem).mockRejectedValueOnce(new Error('locked'));
    await expect(storage.setItem(name,'token')).rejects.toThrow('locked');
    expect(data.values.size).toBe(0);
    await storage.setItem(name,'valid');
    vi.mocked(keys.store.getItem).mockRejectedValueOnce(new Error('locked'));
    await expect(storage.getItem(name)).rejects.toThrow('locked');
    expect(await storage.getItem(name)).toBe('valid');
  });
  it('does not save plaintext if encryption fails and preserves previous ciphertext',async()=>{
    const {storage,data,cipher}=fixture();
    await storage.setItem(name,'old');
    vi.mocked(cipher.seal).mockRejectedValueOnce(new Error('encryption failed'));
    await expect(storage.setItem(name,'new')).rejects.toThrow('encryption failed');
    expect(data.values.has(name)).toBe(false);
    expect(await storage.getItem(name)).toBe('old');
  });
  it('serializes overlapping reads, writes and removals without resurrecting sessions',async()=>{
    const {storage,data,keys}=fixture();
    const first=storage.setItem(name,'first');
    const read=storage.getItem(name);
    const second=storage.setItem(name,'second');
    const remove=storage.removeItem(name);
    await Promise.all([first,second,remove]);
    expect(await read).toBe('first');
    expect(await storage.getItem(name)).toBeNull();
    expect(keys.values.size).toBe(0);
    expect(data.values.size).toBe(0);
  });
  it('still destroys the key when ciphertext deletion fails',async()=>{
    const {storage,data,keys}=fixture();
    await storage.setItem(name,'session');
    vi.mocked(data.store.removeItem).mockRejectedValueOnce(new Error('failed'));
    await expect(storage.removeItem(name)).rejects.toThrow('completely cleared');
    expect(keys.values.has(encryptedName)).toBe(false);
    expect(await storage.getItem(name)).toBeNull();
  });
  it('still clears ciphertext when key deletion fails',async()=>{
    const {storage,data,keys}=fixture();
    await storage.setItem(name,'session');
    vi.mocked(keys.store.removeItem).mockRejectedValueOnce(new Error('locked'));
    await expect(storage.removeItem(name)).rejects.toThrow('completely cleared');
    expect(data.values.has(encryptedName)).toBe(false);
    expect(await storage.getItem(name)).toBeNull();
  });
});
