import {describe,it,expect} from 'vitest'
import {readPrivateProductTransfer} from './private-product-file'
import {PRIVATE_PRODUCT_FORMAT,MAX_PRIVATE_PRODUCT_FILE_BYTES} from '@swatchwell/shared'
import {jpegFixture} from '../../../../../supabase/functions/import-wardrobe-product/image-fixtures.ts'
const product={name:'Blue Oxford shirt',brand:'Example',category:'Shirts',colors:['#112233'],sourceUrl:'https://www.charlestyrwhitt.com/eu/shirt.html',image:null}
const bundle=(image:unknown)=>new File([JSON.stringify({format:PRIVATE_PRODUCT_FORMAT,product:{...product,image}})],'product.swatchwell.json')
const encoded=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes))
describe('local transfer file validation',()=>{
  it('imports metadata without requesting any external photo',async()=>{
    expect(await readPrivateProductTransfer(bundle(null))).toMatchObject(product)
  })
  it('preserves the original encoded photo bytes',async()=>{
    const bytes=jpegFixture(1200,1800)
    const result=await readPrivateProductTransfer(bundle({contentType:'image/jpeg',base64:encoded(bytes)}))
    expect(result.image?.type).toBe('image/jpeg')
    expect(new Uint8Array(await result.image!.arrayBuffer())).toEqual(bytes)
  })
  it('rejects thumbnails, invalid bytes, content-type mismatches and excessive file size',async()=>{
    for(const image of [
      {contentType:'image/jpeg',base64:encoded(jpegFixture(200,300))},
      {contentType:'image/jpeg',base64:'AAAA'},
      {contentType:'image/png',base64:encoded(jpegFixture(1200,1800))}
    ])await expect(readPrivateProductTransfer(bundle(image))).rejects.toThrow('invalid_private_product_file')
    await expect(readPrivateProductTransfer(new File([' '.repeat(MAX_PRIVATE_PRODUCT_FILE_BYTES+1)],'too-large.json'))).rejects.toThrow('invalid_private_product_file')
  })
})
