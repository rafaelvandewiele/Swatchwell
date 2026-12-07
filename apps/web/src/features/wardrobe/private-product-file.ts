import {MAX_PRIVATE_PRODUCT_FILE_BYTES,parsePrivateProductFile,type ImportedProduct} from '@swatchwell/shared'
import {inspectRasterImage,isFullSizeProductPhoto} from '../../../../../supabase/functions/import-wardrobe-product/image-quality.ts'

// A local file is untrusted. Check size before reading; inspect actual encoded
// bytes, never render a remote URL or SVG, and keep the original raster bytes.
// No network, and nothing is persisted until the normal Add to wardrobe step.
export async function readPrivateProductTransfer(file: File): Promise<Omit<ImportedProduct,'image'>&{image:File|null}> {
  if(!file.size||file.size>MAX_PRIVATE_PRODUCT_FILE_BYTES)throw new Error('invalid_private_product_file')
  const data=parsePrivateProductFile(await file.text())
  if(!data)throw new Error('invalid_private_product_file')
  let image:File|null=null
  if(data.image){
    const bytes=Uint8Array.from(atob(data.image.base64),char=>char.charCodeAt(0))
    const info=inspectRasterImage(bytes)
    if(bytes.length>2_000_000||!isFullSizeProductPhoto(info)||info?.contentType!==data.image.contentType)throw new Error('invalid_private_product_file')
    image=new File([bytes],'private-product.'+(info.contentType==='image/jpeg'?'jpg':info.contentType.split('/')[1]),{type:info.contentType})
  }
  return {...data,image}
}
