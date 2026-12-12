import { supabase } from './supabase'
import { optimizeWardrobePhoto } from './image-compression'
import { isRemovedWardrobePhoto, scopedLegacyPhotoKeys, hasScopedLegacyPhoto } from '@swatchwell/shared'

const BUCKET = 'wardrobe-photos'
const DB_NAME = 'swatchwell-wardrobe'
const STORE_NAME = 'photos'

function openPhotoDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Local photo database is blocked.'))
  })
}

async function readLegacyPhoto(keys: string[]): Promise<Blob | null> {
  const db = await openPhotoDatabase()

  try {
    if (!db.objectStoreNames.contains(STORE_NAME)) return null

    for (const key of [...new Set(keys.filter(Boolean))]) {
      const photo = await new Promise<Blob | null>((resolve, reject) => {
        const request = db.transaction(STORE_NAME, 'readonly')
          .objectStore(STORE_NAME)
          .get(key)

        request.onsuccess = () => {
          resolve(request.result instanceof Blob ? request.result : null)
        }
        request.onerror = () => reject(request.error)
      })

      if (photo) return photo
    }

    return null
  } finally {
    db.close()
  }
}

export function wardrobePhotoPath(userId: string, itemId: string): string {
  // A wardrobe item identifies one object under its owner's folder.
  if (!userId || !itemId || /[\/\\\u0000-\u001f]/.test(userId+itemId) || ['.','..'].includes(userId) || ['.','..'].includes(itemId)) {
    throw new Error('Invalid wardrobe photo path.')
  }
  return userId+'/'+itemId
}

async function clearLegacyPhotos(userId:string,itemId:string,legacyKey?:string):Promise<void> {
  const db = await openPhotoDatabase()
  try {
    if (!db.objectStoreNames.contains(STORE_NAME)) return
    await new Promise<void>((resolve,reject)=>{
      const transaction=db.transaction(STORE_NAME,'readwrite')
      transaction.oncomplete=()=>resolve()
      transaction.onerror=()=>reject(transaction.error??new Error('Local photo deletion failed.'))
      transaction.onabort=()=>reject(transaction.error??new Error('Local photo deletion aborted.'))
      const store=transaction.objectStore(STORE_NAME)
      for(const key of scopedLegacyPhotoKeys(userId,itemId,legacyKey)) store.delete(key)
    })
  } finally { db.close() }
}

export async function uploadWardrobePhoto(
  userId: string,
  itemId: string,
  photo: Blob,
  beforeUpload?: () => Promise<void>,
): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.')

  const path = wardrobePhotoPath(userId, itemId)
  const optimized = await optimizeWardrobePhoto(photo)
  // Recheck the edit after the potentially slow local decode/encode.
  await beforeUpload?.()

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, optimized, {
      upsert: true,
      contentType: optimized.type,
    })

  if (error) throw error

  return path
}

export async function getWardrobePhotoUrl(
  userId: string,
  itemId: string,
  legacyKey?: string,
): Promise<string | null> {
  if (!supabase || isRemovedWardrobePhoto(legacyKey)) return null

  const path = wardrobePhotoPath(userId, itemId)

  const { data: existing, error: signingError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 3600)

  if (existing?.signedUrl) return existing.signedUrl

  // A modern path, an explicit removal, or a temporary signing error must
  // never cause an old browser copy to be uploaded again. Require the exact
  // account-scoped migration key, a not-found response and a fresh row.
  if (!hasScopedLegacyPhoto(userId,legacyKey) ||
      !/^(?:object not found|not found)$/i.test(signingError?.message??'')) return null
  const {data:latest,error:latestError}=await supabase.from('user_style_data')
    .select('wardrobe').eq('user_id',userId).maybeSingle()
  if(latestError||!Array.isArray(latest?.wardrobe)||!latest.wardrobe.some((entry:unknown)=>
    !!entry&&typeof entry==='object'&&'id' in entry&&entry.id===itemId&&'imageKey' in entry&&entry.imageKey===legacyKey)) return null
  const legacyPhoto=await readLegacyPhoto(scopedLegacyPhotoKeys(userId,itemId,legacyKey))
  if(!legacyPhoto)return null

  // Migration is insert-only: do not overwrite a newer photo.
  // Never discard the only recoverable legacy copy if a browser cannot
  // encode it. A new user-selected photo follows the strict upload policy.
  const migratedPhoto=await optimizeWardrobePhoto(legacyPhoto).catch(()=>legacyPhoto)
  const {error:uploadError}=await supabase.storage.from(BUCKET).upload(path,migratedPhoto,{
    upsert:false,contentType:migratedPhoto.type||'image/jpeg'
  })
  if(uploadError)throw uploadError
  await clearLegacyPhotos(userId,itemId,legacyKey)

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 3600)

  if (error) throw error

  return data?.signedUrl ?? null
}

export async function deleteWardrobePhoto(
  userId: string,
  itemId: string,
  legacyKey?: string,
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const path=wardrobePhotoPath(userId,itemId)
  // Remove same-account browser copies first. If this fails, keep the cloud
  // object and report failure; do not silently leave a resurrection source.
  await clearLegacyPhotos(userId,itemId,legacyKey)

  const { error } = await supabase.storage
    .from(BUCKET)
    .remove([path])

  if (error) throw error
}

// Delete only legacy cache entries explicitly scoped to the confirmed owner.
export async function clearScopedWardrobePhotoCache(userId:string):Promise<void>{
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(userId)||typeof indexedDB==='undefined')return
  const db=await openPhotoDatabase()
  try{
    if(!db.objectStoreNames.contains(STORE_NAME))return
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(STORE_NAME,'readwrite'),store=tx.objectStore(STORE_NAME)
      tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??new Error('Photo cache cleanup aborted'))
      const cursor=store.openKeyCursor()
      cursor.onsuccess=()=>{const entry=cursor.result;if(!entry)return;if(typeof entry.primaryKey==='string'&&entry.primaryKey.startsWith(userId+':'))store.delete(entry.primaryKey);entry.continue()}
    })
  }finally{db.close()}
}
