import { normalizeImportedProduct, readProductImportError, fullSizeImportedPhotoDimensions, matchesImportedProductRequest, normalizePrivateImportRequestUrl, isActiveImportUrl, isKnownRetailerNavigation, type ImportedProduct } from '@swatchwell/shared'
import { supabase } from '../../lib/supabase'
import { photoPalette } from './photo-colours'

export async function importWardrobeProduct(url: string): Promise<Omit<ImportedProduct, 'image'> & { image: File | null }> {
  const requestUrl = normalizePrivateImportRequestUrl(url)
  if (!requestUrl) throw new Error('invalid_url')
  if (!isActiveImportUrl(requestUrl)) throw new Error('unsupported_retailer')
  if (isKnownRetailerNavigation(requestUrl)) throw new Error('not_a_product')
  if (!supabase) throw new Error('not_configured')
  const { data: raw, error } = await supabase.functions.invoke<unknown>('import-wardrobe-product', { body: { url: requestUrl, purpose: "private-wardrobe-v1", privateUse: true, includePhoto: true, allowIndependentSource: true } })
  if (error) throw new Error(await readProductImportError(error))
  const data = normalizeImportedProduct(raw)
  if (!data) throw new Error('import_failed')
  if (!matchesImportedProductRequest(requestUrl,raw)) throw new Error('not_a_product')
  let image: File | null = null
  if (data.image && ['image/jpeg', 'image/png', 'image/webp'].includes(data.image.contentType) && typeof data.image.base64 === 'string' && data.image.base64.length <= 2_700_000) {
    try {
      const bytes = Uint8Array.from(atob(data.image.base64), (char) => char.charCodeAt(0))
      if (bytes.length <= 2_000_000) {
        const candidate = new File([bytes], 'imported-product.' + (data.image.contentType === 'image/jpeg' ? 'jpg' : data.image.contentType.split('/')[1]), { type: data.image.contentType })
        // Structural checks on the server do not guarantee that the browser
        // can decode the full raster. Validate locally without reading pixels.
        const dimensions=fullSizeImportedPhotoDimensions(await decodeImportedPhoto(candidate))
        if(dimensions){
          image=candidate
          return {...data,image,photoDimensions:dimensions,photoStatus:"imported"}
        }
      }
    } catch { /* The other details can still be imported. */ }
  }
  return { ...data, image, ...(data.image?{photoStatus:"quality_rejected" as const,photoDimensions:undefined}:{}) }
}

async function decodeImportedPhoto(file:File):Promise<{width:number;height:number}|null>{
  // HTMLImageElement works even when createImageBitmap is unavailable.
  const url=URL.createObjectURL(file)
  let preview:HTMLImageElement|undefined
  let timeout:ReturnType<typeof setTimeout>|undefined
  try{
    const image=new Image()
    preview=image
    return await new Promise<{width:number;height:number}|null>(resolve=>{
      image.onload=()=>resolve({width:image.naturalWidth,height:image.naturalHeight})
      image.onerror=()=>resolve(null)
      timeout=setTimeout(()=>resolve(null),5000)
      image.src=url
    })
  }finally{
    if(timeout!==undefined)clearTimeout(timeout)
    try{
      if(preview){preview.onload=null;preview.onerror=null;preview.src=""}
    }catch{ /* Preview cleanup must not discard an already validated photo. */ }
    finally{URL.revokeObjectURL(url)}
  }
}

// Local colour fallback: not garment segmentation. Always review the estimate.
export async function estimatePhotoColours(file: File): Promise<string[]> {
  try {
    const bitmap = await createImageBitmap(file)
    try {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 64
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context) return []
      context.drawImage(bitmap, 0, 0, 64, 64)
      const pixels = context.getImageData(16, 16, 32, 32).data
      return photoPalette(pixels)
    } finally { bitmap.close() }
  } catch { return [] }
}
