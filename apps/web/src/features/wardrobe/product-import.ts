import type { ImportedProduct } from '@swatchwell/shared'
import { supabase } from '../../lib/supabase'

export async function importWardrobeProduct(url: string): Promise<Omit<ImportedProduct, 'image'> & { image: File | null }> {
  if (!supabase) throw new Error('not_configured')
  const { data, error } = await supabase.functions.invoke<ImportedProduct>('import-wardrobe-product', { body: { url } })
  if (error) {
    if ('context' in error && error.context instanceof Response) {
      const failure = await error.context.json().catch(() => null)
      if (failure?.error === 'unsupported_retailer') throw new Error('unsupported_retailer')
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
      const bins = new Map<string, { count: number; sum: number[] }>()
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 200) continue
        const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]]
        const key = rgb.map((value) => Math.min(7, Math.floor(value / 32))).join(',')
        const bin = bins.get(key) ?? { count: 0, sum: [0, 0, 0] }
        bin.count++
        rgb.forEach((value, index) => { bin.sum[index] += value })
        bins.set(key, bin)
      }
      const ranked = [...bins.values()].sort((a, b) => b.count - a.count)
      const first = ranked[0]
      if (!first || first.count < 64) return []
      return ['#' + first.sum.map((value) => Math.round(value / first.count).toString(16).padStart(2, '0')).join('').toUpperCase()]
    } finally { bitmap.close() }
  } catch { return [] }
}
