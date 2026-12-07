// Supabase's storage contract. Keep platform-specific cryptography outside this
// module so ordering and failure behavior can be tested without a device.
export interface SessionStore {
  getItem(key:string):Promise<string|null>;
  setItem(key:string,value:string):Promise<void>;
  removeItem(key:string):Promise<void>;
}
export interface SessionCipher {
  generateKey():Promise<string>;
  seal(value:string,key:string,context:string):Promise<string>;
  open(value:string,key:string,context:string):Promise<string>;
}
const PREFIX='swatchwell.auth.secure.v1.';
export function createSecureSessionStorage(data:SessionStore,keys:SessionStore,cipher:SessionCipher):SessionStore {
  const pending=new Map<string,Promise<void>>();
  function run<T>(name:string,operation:(storageKey:string)=>Promise<T>):Promise<T>{
    if(!/^[A-Za-z0-9._-]+$/.test(name)||name.startsWith(PREFIX))return Promise.reject(new Error('Invalid auth storage key.'));
    const storageKey=PREFIX+name;
    const result=(pending.get(name)??Promise.resolve()).then(()=>operation(storageKey));
    const tail=result.then(()=>{},()=>{});
    pending.set(name,tail);
    void tail.then(()=>{if(pending.get(name)===tail)pending.delete(name);});
    return result;
  }
  return {
    getItem:name=>run(name,async storageKey=>{
      // Never restore a plaintext token from an older app version. A fresh
      // sign-in is required; this does not change the user's cloud account.
      await data.removeItem(name);
      const encrypted=await data.getItem(storageKey);
      if(encrypted===null)return null;
      const key=await keys.getItem(storageKey);
      if(key===null){
        // A restored backup or reinstalled app may have ciphertext but no key.
        await data.removeItem(storageKey);
        return null;
      }
      return cipher.open(encrypted,key,storageKey);
    }),
    setItem:(name,value)=>run(name,async storageKey=>{
      await data.removeItem(name);
      let key=await keys.getItem(storageKey);
      if(key===null){
        // Discard any orphan ciphertext before assigning a new key.
        await data.removeItem(storageKey);
        key=await cipher.generateKey();
        await keys.setItem(storageKey,key);
      }
      const encrypted=await cipher.seal(value,key,storageKey);
      await data.setItem(storageKey,encrypted);
    }),
    removeItem:name=>run(name,async storageKey=>{
      // Try all removals even if one backend fails. Key deletion alone makes
      // a leftover encrypted value unusable; deleting the data also revokes
      // local access if Keychain/Keystore temporarily refuses deletion.
      let failed=false;
      for(const remove of [
        ()=>keys.removeItem(storageKey),
        ()=>data.removeItem(storageKey),
        ()=>data.removeItem(name),
      ]){
        try{await remove();}catch{failed=true;}
      }
      if(failed)throw new Error('Secure auth storage could not be completely cleared.');
    }),
  };
}
