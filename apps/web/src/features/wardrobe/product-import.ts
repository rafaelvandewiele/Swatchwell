import type { ImportedProduct } from '@swatchwell/shared'
import { supabase } from '../../lib/supabase'
import { photoPalette } from './photo-colours'

export async function importWardrobeProduct(url: string): Promise<Omit<ImportedProduct, 'image'> & { image: File | null }> {
  if (!supabase) throw new Error('not_configured')
  const { data, error } = await supabase.functions.invoke<ImportedProduct>('import-wardrobe-product', { body: { url } })
  if (error) {
    if ('context' in error && error.context instanceof Response) {
      const failure = await error.context.json().catch(() => null)
      if (failure?.error === 'unsupported_retailer') throw new Error('unsupported_retailer')
      if (failure?.error === 'rate_limited') throw new Error('rate_limited')
    }
    throw new Error('import_failed')
  }
  if (!data || typeof data.name !== 'string' || !data.name.trim() || !Array.isArray(data.colors)) throw new Error('invalid_product')
  let image: File | null = null
  if (data.image && ['image/jpeg', 'image/png', 'image/webp'].includes(data.image.contentType) && typeof data.image.base64 === 'string' && data.image.base64.length <= 2_700_000) {
    try {
      const bytes = Uint8Array.from(atob(data.image.base64), (char) => char.charCodeAt(0))
      if (bytes.length <= 2_000_000) image = new File([bytes], 'imported-product.' + (data.image.contentType === 'image/jpeg' ? 'jpg' : data.image.contentType.split('/')[1]), { type: data.image.contentType })
    } catch { /* The other details can still be imported. */ }
  }
  const colors = [...new Set(data.colors.filter((color) => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color)))].slice(0, 6)
  return { ...data, colors, image }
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
