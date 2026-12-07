import AsyncStorage from '@react-native-async-storage/async-storage';
import {AESEncryptionKey,AESSealedData,aesDecryptAsync,aesEncryptAsync} from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import {createSecureSessionStorage,type SessionCipher} from './secure-session-storage';

// Only short AES keys go into SecureStore; large session JSON and PKCE values
// are authenticated ciphertext in AsyncStorage. No plaintext fallback.
const options:SecureStore.SecureStoreOptions={
  keychainService:'app.swatchwell.mobile.auth.v1',
  keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
const cipher:SessionCipher={
  async generateKey(){return (await AESEncryptionKey.generate()).encoded('hex');},
  async seal(value,key,context){
    const imported=await AESEncryptionKey.import(key,'hex');
    // Encode the complete Unicode string into ASCII before base64 encoding.
    const sealed=await aesEncryptAsync(btoa(encodeURIComponent(value)),imported,{additionalData:btoa(context)});
    const combined=await sealed.combined('base64');
    if(typeof combined!=='string')throw new Error('Secure auth encryption failed.');
    return combined;
  },
  async open(value,key,context){
    const imported=await AESEncryptionKey.import(key,'hex');
    const decoded=await aesDecryptAsync(AESSealedData.fromCombined(value),imported,{output:'base64',additionalData:btoa(context)});
    if(typeof decoded!=='string')throw new Error('Secure auth decryption failed.');
    return decodeURIComponent(atob(decoded));
  },
};
export const nativeSessionStorage=createSecureSessionStorage(AsyncStorage,{
  getItem:key=>SecureStore.getItemAsync(key,options),
  setItem:(key,value)=>SecureStore.setItemAsync(key,value,options),
  removeItem:key=>SecureStore.deleteItemAsync(key,options),
},cipher);
