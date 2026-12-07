import {randomUUID} from 'expo-crypto';

// Expo uses the device's cryptographically secure random provider. Never
// substitute Math.random or a timestamp if the module is unavailable.
export function secureNativeId():string{
  const id=randomUUID();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))throw new Error('Secure identifiers are unavailable.');
  return id;
}

export const secureWearEntryId=secureNativeId;
