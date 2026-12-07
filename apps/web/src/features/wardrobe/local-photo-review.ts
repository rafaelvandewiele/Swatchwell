import { photoDimensionQuality, screenPhotoComposition, type PhotoDimensionQuality, type PhotoComposition } from '@swatchwell/shared'

export type GarmentPhotoReview = {
  width: number
  height: number
  dimensionQuality: PhotoDimensionQuality
  composition: PhotoComposition['status'] | 'unavailable'
}

// Inspect the already loaded, user-selected local preview. No fetch, new
// decoding request, original-byte modification, remote model or persistence.
// Only a tiny aspect-preserving canvas is used; skip excessive dimensions.
export function reviewLoadedGarmentPhoto(image: HTMLImageElement): GarmentPhotoReview {
  const width = image.naturalWidth
  const height = image.naturalHeight
  const result: GarmentPhotoReview = { width, height, dimensionQuality: photoDimensionQuality(width, height), composition: 'unavailable' }
  if (!image.complete || result.dimensionQuality === 'unknown' || width * height > 32_000_000) return result
  const factor = 64 / Math.max(width, height)
  const w = Math.max(1, Math.round(width * factor))
  const h = Math.max(1, Math.round(height * factor))
  if (Math.min(w, h) < 16) return { ...result, composition: 'uncertain' }
  let canvas: HTMLCanvasElement | undefined
  try {
    canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return result
    context.drawImage(image, 0, 0, w, h)
    const composition = screenPhotoComposition(context.getImageData(0, 0, w, h).data, w, h).status
    return { ...result, composition }
  } catch { return result }
  finally { if (canvas) canvas.width = canvas.height = 0 }
}
