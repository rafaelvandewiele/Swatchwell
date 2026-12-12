import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {fitPhotoDimensions,optimizeWardrobePhoto,PHOTO_MAX_INPUT_BYTES,PHOTO_MAX_STORED_BYTES,PHOTO_TARGET_BYTES,WardrobePhotoOptimizationError} from './image-compression'

const png=(size:number)=>new Blob([Uint8Array.of(137,80,78,71,13,10,26,10),new Uint8Array(size-8)],{type:'image/png'})
const jpeg=(size:number)=>new Blob([Uint8Array.of(255,216,255),new Uint8Array(size-3)],{type:'image/jpeg'})
const output=(size:number,type:string)=>new Blob([new Uint8Array(size)],{type})
let width=2400,height=3200,broken=false
const create=vi.fn(()=> 'blob:synthetic')
const revoke=vi.fn()
const clear=vi.fn()
const draw=vi.fn()
const encode=vi.fn<(type:string,quality:number,width:number,height:number)=>Blob|null>()
const canvas={
  width:0,height:0,
  getContext:()=>({drawImage:draw,imageSmoothingEnabled:false,imageSmoothingQuality:'low'}),
  toBlob:(callback:(blob:Blob|null)=>void,type:string,quality:number)=>callback(encode(type,quality,canvas.width,canvas.height))
}
class FakeImage {
  naturalWidth=width
  naturalHeight=height
  onload:(()=>void)|null=null
  onerror:(()=>void)|null=null
  set src(_url:string){queueMicrotask(()=>broken?this.onerror?.():this.onload?.())}
  removeAttribute=clear
}
beforeEach(()=>{
  vi.clearAllMocks();width=2400;height=3200;broken=false
  encode.mockReset().mockImplementation(()=>output(120_000,'image/webp'))
  vi.stubGlobal('URL',{createObjectURL:create,revokeObjectURL:revoke})
  vi.stubGlobal('Image',FakeImage)
  vi.stubGlobal('document',{createElement:()=>canvas})
})
afterEach(()=>vi.unstubAllGlobals())

describe('wardrobe photo optimization',()=>{
  it('preserves portrait, landscape and tiny proportions without enlargement',()=>{
    expect(fitPhotoDimensions(2400,3200)).toEqual({width:960,height:1280})
    expect(fitPhotoDimensions(4000,2000)).toEqual({width:1280,height:640})
    expect(fitPhotoDimensions(120,60)).toEqual({width:120,height:60})
    expect(()=>fitPhotoDimensions(0,100)).toThrow(WardrobePhotoOptimizationError)
    expect(()=>fitPhotoDimensions(10000,10000)).toThrow(WardrobePhotoOptimizationError)
  })
  it('re-encodes a large source once as WebP, cleans the bitmap and object URL',async()=>{
    const result=await optimizeWardrobePhoto(png(2_000_000))
    expect(result.type).toBe('image/webp')
    expect(result.size).toBe(120_000)
    expect(encode).toHaveBeenCalledWith('image/webp',0.82,960,1280)
    expect(draw).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledWith('blob:synthetic')
    expect(clear).toHaveBeenCalledWith('src')
    expect(canvas.width).toBe(0)
    expect(canvas.height).toBe(0)
  })
  it('keeps already small decoded originals without increasing bytes or dimensions',async()=>{
    width=700;height=900
    const original=png(PHOTO_TARGET_BYTES-100)
    expect(await optimizeWardrobePhoto(original)).toBe(original)
    expect(encode).not.toHaveBeenCalled()
    expect(revoke).toHaveBeenCalledTimes(1)
  })
  it('reduces quality then resolution if a detailed image exceeds the cap',async()=>{
    encode.mockImplementation((_type,quality,w,h)=>output(w>720?500_000:quality>0.72?310_000:180_000,'image/webp'))
    const result=await optimizeWardrobePhoto(png(3_000_000))
    expect(result.size).toBeLessThanOrEqual(PHOTO_TARGET_BYTES)
    expect(encode).toHaveBeenCalledWith('image/webp',0.62,960,1280)
    expect(encode).toHaveBeenCalledWith('image/webp',0.72,720,960)
  })
  it('falls back to JPEG for JPEG and PNG for transparent-capable sources when WebP is unavailable',async()=>{
    encode.mockImplementation(type=>output(140_000,type==='image/jpeg'?'image/jpeg':'image/png'))
    expect((await optimizeWardrobePhoto(jpeg(900_000))).type).toBe('image/jpeg')
    expect((await optimizeWardrobePhoto(png(900_000))).type).toBe('image/png')
  })
  it('does not silently upload oversized, corrupt, disguised or unencodable new files',async()=>{
    await expect(optimizeWardrobePhoto(png(PHOTO_MAX_INPUT_BYTES+1))).rejects.toThrow(WardrobePhotoOptimizationError)
    await expect(optimizeWardrobePhoto(new Blob(['<svg/>'],{type:'image/png'}))).rejects.toThrow(WardrobePhotoOptimizationError)
    broken=true
    await expect(optimizeWardrobePhoto(png(900_000))).rejects.toThrow(WardrobePhotoOptimizationError)
    broken=false
    encode.mockImplementation(()=>output(PHOTO_MAX_STORED_BYTES+1,'image/webp'))
    await expect(optimizeWardrobePhoto(png(900_000))).rejects.toThrow(WardrobePhotoOptimizationError)
    expect(revoke).toHaveBeenCalledTimes(2)
  })
})
