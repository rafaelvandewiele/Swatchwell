// Keep the stored garment image small without a paid transformation service.
// A single private raster serves all views; no extra thumbnail object is stored.
export const PHOTO_MAX_INPUT_BYTES = 10 * 1024 * 1024
export const PHOTO_MAX_EDGE = 1280
export const PHOTO_TARGET_BYTES = 220_000
export const PHOTO_MAX_STORED_BYTES = 400_000
const MAX_SOURCE_PIXELS = 64_000_000

type RasterMime = 'image/jpeg' | 'image/png' | 'image/webp'
export class WardrobePhotoOptimizationError extends Error {
  constructor() {
    super('Could not optimize the wardrobe photo.')
    this.name = 'WardrobePhotoOptimizationError'
  }
}

export function fitPhotoDimensions(width: number, height: number, maxEdge = PHOTO_MAX_EDGE) {
  if (![width,height,maxEdge].every(value => Number.isInteger(value) && value > 0) ||
      width * height > MAX_SOURCE_PIXELS || width > 16384 || height > 16384) {
    throw new WardrobePhotoOptimizationError()
  }
  const scale = Math.min(1, maxEdge / Math.max(width,height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

async function rasterMime(photo: Blob): Promise<RasterMime> {
  const b = new Uint8Array(await photo.slice(0,12).arrayBuffer())
  let type: RasterMime | undefined
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) type = 'image/jpeg'
  else if ([137,80,78,71,13,10,26,10].every((v,i) => b[i] === v)) type = 'image/png'
  else if ([82,73,70,70].every((v,i) => b[i] === v) && [87,69,66,80].every((v,i) => b[i+8] === v)) type = 'image/webp'
  if (!type || (photo.type && photo.type !== type && !(type === 'image/jpeg' && photo.type === 'image/jpg'))) {
    throw new WardrobePhotoOptimizationError()
  }
  return type
}

function decodeImage(image: HTMLImageElement, url: string): Promise<void> {
  return new Promise((resolve,reject) => {
    const finish = (ok: boolean) => {
      clearTimeout(timer)
      image.onload = null
      image.onerror = null
      if (ok) resolve()
      else reject(new WardrobePhotoOptimizationError())
    }
    const timer = setTimeout(() => finish(false), 10_000)
    image.onload = () => finish(true)
    image.onerror = () => finish(false)
    image.src = url
  })
}

function encode(canvas: HTMLCanvasElement, type: RasterMime, quality: number): Promise<Blob|null> {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), 5000)
    try {
      canvas.toBlob(blob => { clearTimeout(timer); resolve(blob && blob.size > 0 ? blob : null) }, type, quality)
    } catch { clearTimeout(timer); resolve(null) }
  })
}

/** Decode the complete local photo; keep its aspect ratio and transparency.
 * Browsers without WebP encoding fall back to PNG (or JPEG for JPEG inputs).
 * Never upscale, never upload an oversized/undecodable new original.
 * Small originals may be retained when recompression would increase size.
 */
export async function optimizeWardrobePhoto(photo: Blob): Promise<Blob> {
  if (!photo.size || photo.size > PHOTO_MAX_INPUT_BYTES) throw new WardrobePhotoOptimizationError()
  let url: string | undefined
  let image: HTMLImageElement | undefined
  let canvas: HTMLCanvasElement | undefined
  try {
    const originalType = await rasterMime(photo)
    url = URL.createObjectURL(photo)
    image = new Image()
    await decodeImage(image,url)
    const sourceWidth = image.naturalWidth, sourceHeight = image.naturalHeight
    const initial = fitPhotoDimensions(sourceWidth,sourceHeight)
    const canKeepOriginal = initial.width === sourceWidth && initial.height === sourceHeight && photo.size <= PHOTO_MAX_STORED_BYTES
    const original = photo.type === originalType ? photo : new Blob([photo],{type:originalType})
    // An already compact, decoded photo need not be lossy-encoded again.
    if (canKeepOriginal && photo.size <= PHOTO_TARGET_BYTES) return original
    canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) {
      if (canKeepOriginal) return original
      throw new WardrobePhotoOptimizationError()
    }
    let edge = Math.max(initial.width,initial.height)
    for (let attempt=0;attempt<6;attempt++) {
      const {width,height} = fitPhotoDimensions(sourceWidth,sourceHeight,edge)
      canvas.width = width
      canvas.height = height
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      context.drawImage(image,0,0,width,height)
      let best: Blob | null = null
      let format: RasterMime = 'image/webp'
      for (const quality of [0.82,0.72,0.62]) {
        let candidate = await encode(canvas,format,quality)
        if (format === 'image/webp' && candidate?.type !== 'image/webp') {
          format = originalType === 'image/jpeg' ? 'image/jpeg' : 'image/png'
          candidate = format === 'image/png' && candidate?.type === 'image/png'
            ? candidate : await encode(canvas,format,quality)
        }
        if (candidate && candidate.type === format && candidate.size <= PHOTO_MAX_STORED_BYTES) {
          best ??= candidate
          if (candidate.size <= PHOTO_TARGET_BYTES) {
            return canKeepOriginal && original.size <= candidate.size ? original : candidate
          }
        }
        if (format === 'image/png') break // lossless: quality has no effect
      }
      if (best) return canKeepOriginal && original.size <= best.size ? original : best
      if (canKeepOriginal) return original
      if (edge === 1) break
      edge = Math.max(1,Math.floor(edge * 0.75))
    }
    throw new WardrobePhotoOptimizationError()
  } catch {
    throw new WardrobePhotoOptimizationError()
  } finally {
    if (image) { image.onload = null; image.onerror = null; image.removeAttribute('src') }
    if (canvas) canvas.width = canvas.height = 0
    if (url) URL.revokeObjectURL(url)
  }
}
