import { afterEach, describe, expect, it, vi } from 'vitest'
import { reviewLoadedGarmentPhoto } from './local-photo-review'

function preview(width:number,height:number,complete=true) {
  return {naturalWidth:width,naturalHeight:height,complete} as HTMLImageElement
}

afterEach(()=>vi.unstubAllGlobals())

describe('local photo review with synthetic pixels',()=>{
  it('does not request a canvas for unloaded or very large images',()=>{
    const createElement=vi.fn()
    vi.stubGlobal('document',{createElement})
    expect(reviewLoadedGarmentPhoto(preview(0,0,false))).toMatchObject({dimensionQuality:'unknown',composition:'unavailable'})
    expect(reviewLoadedGarmentPhoto(preview(8000,6000))).toMatchObject({composition:'unavailable'})
    expect(createElement).not.toHaveBeenCalled()
  })
  it('keeps the aspect ratio and releases the temporary canvas',()=>{
    const image=preview(1200,2400)
    const pixels=new Uint8ClampedArray(32*64*4)
    for(let i=0;i<pixels.length;i+=4)pixels.set([240,240,240,255],i)
    const context={drawImage:vi.fn(),getImageData:vi.fn(()=>({data:pixels}))}
    const canvas={width:0,height:0,getContext:vi.fn(()=>context)}
    vi.stubGlobal('document',{createElement:vi.fn(()=>canvas)})
    expect(reviewLoadedGarmentPhoto(image)).toEqual({width:1200,height:2400,dimensionQuality:'adequate',composition:'empty'})
    expect(context.drawImage).toHaveBeenCalledWith(image,0,0,32,64)
    expect(context.getImageData).toHaveBeenCalledWith(0,0,32,64)
    expect([canvas.width,canvas.height]).toEqual([0,0])
  })
  it('reports uncertainty and cleans up on decoder errors',()=>{
    const context={drawImage:vi.fn(()=>{throw Error('decode failed')})}
    const canvas={width:0,height:0,getContext:vi.fn(()=>context)}
    vi.stubGlobal('document',{createElement:vi.fn(()=>canvas)})
    expect(reviewLoadedGarmentPhoto(preview(400,800))).toMatchObject({dimensionQuality:'low-resolution',composition:'unavailable'})
    expect([canvas.width,canvas.height]).toEqual([0,0])
  })
})
