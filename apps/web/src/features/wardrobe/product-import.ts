import { normalizeImportedProduct, readProductImportError, normalizePrivateImportRequestUrl, isActiveImportUrl, type ImportedProduct } from '@swatchwell/shared'
import { supabase } from '../../lib/supabase'
import { photoPalette } from './photo-colours'

export async function importWardrobeProduct(url: string): Promise<Omit<ImportedProduct, 'image'> & { image: File | null }> {
  const requestUrl=normalizePrivateImportRequestUrl(url)
  if(!requestUrl)throw new Error('invalid_url')
  if(!isActiveImportUrl(requestUrl))throw new Error('unsupported_retailer')
  if (!supabase) throw new Error('not_configured')
  const { data: raw, error } = await supabase.functions.invoke<unknown>('import-wardrobe-product', { body: { url:requestUrl, purpose: "private-wardrobe-v1", privateUse: true, includePhoto: true, allowIndependentSource: true } })
  if (error) throw new Error(await readProductImportError(error))
  const data = normalizeImportedProduct(raw)
  if (!data) throw new Error('import_failed')
  let image: File | null = null
  if (data.image && ['image/jpeg', 'image/png', 'image/webp'].includes(data.image.contentType) && typeof data.image.base64 === 'string' && data.image.base64.length <= 2_700_000) {
    try {
      const bytes = Uint8Array.from(atob(data.image.base64), (char) => char.charCodeAt(0))
      if (bytes.length <= 2_000_000) {
        const candidate = new File([bytes], 'imported-product.' + (data.image.contentType === 'image/jpeg' ? 'jpg' : data.image.contentType.split('/')[1]), { type: data.image.contentType })
        // Structural checks on the server do not guarantee that the browser
        // can decode the full raster. Validate locally without reading pixels.
        const dimensions=await decodeImportedPhoto(candidate)
        if(dimensions&&Math.min(dimensions.width,dimensions.height)>=600&&Math.max(dimensions.width,dimensions.height)>=1000&&dimensions.width<=12000&&dimensions.height<=12000&&dimensions.width*dimensions.height<=32_000_000){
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
  const preview=new Image()
  let timeout:ReturnType<typeof setTimeout>|undefined
  try{
    return await new Promise<{width:number;height:number}|null>(resolve=>{
      preview.onload=()=>resolve({width:preview.naturalWidth,height:preview.naturalHeight})
      preview.onerror=()=>resolve(null)
      timeout=setTimeout(()=>resolve(null),5000)
      preview.src=url
    })
  }finally{
    if(timeout!==undefined)clearTimeout(timeout)
    preview.onload=null;preview.onerror=null;preview.src=""
    URL.revokeObjectURL(url)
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
