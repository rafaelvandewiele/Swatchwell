import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {REMOVED_WARDROBE_PHOTO_KEY} from '@swatchwell/shared'
import {deleteWardrobePhoto,getWardrobePhotoUrl,uploadWardrobePhoto,wardrobePhotoPath} from './wardrobe-photos'

const mock=vi.hoisted(()=>{
  const sign=vi.fn(),upload=vi.fn(),remove=vi.fn(),row=vi.fn(),optimize=vi.fn()
  const bucket=vi.fn(()=>({createSignedUrl:sign,upload,remove}))
  const from=vi.fn(()=>({select:()=>({eq:()=>({maybeSingle:row})})}))
  return {sign,upload,remove,row,bucket,from,optimize}
})
vi.mock('./supabase',()=>({supabase:{storage:{from:mock.bucket},from:mock.from}}))
vi.mock('./image-compression',()=>({optimizeWardrobePhoto:mock.optimize}))

function localDatabase(files:Map<string,Blob>,fail=false){
  const removed:string[]=[]
  const events:string[]=[]
  const db={
    objectStoreNames:{contains:()=>true},
    close:vi.fn(),
    transaction:(_store:string,mode:string)=>{
      const tx:{error:Error|null;oncomplete?:()=>void;onerror?:()=>void;onabort?:()=>void;objectStore:()=>unknown}={
        error:fail?new Error('Local transaction failed'):null,
        objectStore:()=>({
          delete:(key:string)=>{removed.push(key);if(!fail)files.delete(key)},
          get:(key:string)=>{
            const request:{result?:Blob;onsuccess?:()=>void}={result:files.get(key)}
            queueMicrotask(()=>request.onsuccess?.())
            return request
          }
        })
      }
      if(mode==='readwrite')queueMicrotask(()=>{
        events.push('local transaction')
        if(fail)tx.onabort?.();else tx.oncomplete?.()
      })
      return tx
    }
  }
  const open=vi.fn(()=>{
    const request:{result:typeof db;onsuccess?:()=>void}={result:db}
    queueMicrotask(()=>request.onsuccess?.())
    return request
  })
  vi.stubGlobal('indexedDB',{open})
  return {removed,events,open}
}
beforeEach(()=>{
  vi.clearAllMocks()
  mock.sign.mockReset().mockResolvedValue({data:null,error:{message:'Object not found'}})
  mock.row.mockReset().mockResolvedValue({data:{wardrobe:[]},error:null})
  mock.remove.mockReset().mockResolvedValue({data:[],error:null})
  mock.upload.mockReset().mockResolvedValue({data:{},error:null})
  mock.optimize.mockReset().mockImplementation(async (blob:Blob)=>blob)
})
afterEach(()=>vi.unstubAllGlobals())

describe('private wardrobe photo storage',()=>{
  it('uploads only the optimized raster at the existing private object path',async()=>{
    const original=new Blob(['original'],{type:'image/png'})
    const optimized=new Blob(['tiny'],{type:'image/webp'})
    const guard=vi.fn(async()=>{expect(mock.optimize).toHaveBeenCalledWith(original);expect(mock.upload).not.toHaveBeenCalled()})
    mock.optimize.mockResolvedValueOnce(optimized)
    await expect(uploadWardrobePhoto('owner','piece',original,guard)).resolves.toBe('owner/piece')
    expect(guard).toHaveBeenCalledTimes(1)
    expect(mock.upload).toHaveBeenCalledWith('owner/piece',optimized,{upsert:true,contentType:'image/webp'})
  })
  it('never sends the original after a new photo optimization failure or stale edit',async()=>{
    const photo=new Blob(['original'],{type:'image/png'})
    mock.optimize.mockRejectedValueOnce(new Error('Invalid photo'))
    await expect(uploadWardrobePhoto('owner','piece',photo)).rejects.toThrow('Invalid photo')
    await expect(uploadWardrobePhoto('owner','piece',photo,async()=>{throw new Error('Stale edit')})).rejects.toThrow('Stale edit')
    expect(mock.upload).not.toHaveBeenCalled()
  })
  it('does not contact cloud or browser storage for a removal marker',async()=>{
    const db=localDatabase(new Map())
    expect(await getWardrobePhotoUrl('owner','piece',REMOVED_WARDROBE_PHOTO_KEY)).toBeNull()
    expect(mock.bucket).not.toHaveBeenCalled()
    expect(db.open).not.toHaveBeenCalled()
  })
  it('does not restore local photos for current cloud keys or transient signing failures',async()=>{
    const db=localDatabase(new Map([['owner:piece',new Blob(['synthetic'])]]))
    expect(await getWardrobePhotoUrl('owner','piece','owner/piece')).toBeNull()
    mock.sign.mockResolvedValueOnce({data:null,error:{message:'Network error'}})
    expect(await getWardrobePhotoUrl('owner','piece','owner:piece')).toBeNull()
    expect(db.open).not.toHaveBeenCalled()
    expect(mock.upload).not.toHaveBeenCalled()
  })
  it('does not resurrect a stale legacy key after another device records removal',async()=>{
    const db=localDatabase(new Map([['owner:legacy',new Blob(['synthetic'])]]))
    mock.row.mockResolvedValueOnce({data:{wardrobe:[{id:'piece',imageKey:REMOVED_WARDROBE_PHOTO_KEY}]},error:null})
    expect(await getWardrobePhotoUrl('owner','piece','owner:legacy')).toBeNull()
    expect(db.open).not.toHaveBeenCalled()
    expect(mock.upload).not.toHaveBeenCalled()
  })
  it('allows one insert-only migration of a matching explicitly scoped legacy key',async()=>{
    const blob=new Blob(['synthetic'],{type:'image/png'})
    const db=localDatabase(new Map([['owner:legacy',blob]]))
    mock.row.mockResolvedValueOnce({data:{wardrobe:[{id:'piece',imageKey:'owner:legacy'}]},error:null})
    mock.sign.mockResolvedValueOnce({data:null,error:{message:'Object not found'}}).mockResolvedValueOnce({data:{signedUrl:'https://example.invalid/signed'},error:null})
    expect(await getWardrobePhotoUrl('owner','piece','owner:legacy')).toBe('https://example.invalid/signed')
    expect(mock.upload).toHaveBeenCalledWith('owner/piece',blob,{upsert:false,contentType:'image/png'})
    expect(db.removed).toEqual(['owner:legacy','owner:piece'])
  })
  it('purges only account-scoped local keys before requesting cloud deletion',async()=>{
    const files=new Map([['owner:piece',new Blob(['a'])],['other:piece',new Blob(['b'])],['piece',new Blob(['c'])]])
    const db=localDatabase(files)
    mock.remove.mockImplementationOnce(async()=>{expect(db.events).toEqual(['local transaction']);return {data:[],error:null}})
    await deleteWardrobePhoto('owner','piece','other:piece')
    expect(db.removed).toEqual(['owner:piece'])
    expect([...files.keys()]).toEqual(['other:piece','piece'])
    expect(mock.remove).toHaveBeenCalledWith(['owner/piece'])
  })
  it('stops and reports failed local or cloud deletion',async()=>{
    localDatabase(new Map(),true)
    await expect(deleteWardrobePhoto('owner','piece')).rejects.toThrow('Local transaction failed')
    expect(mock.remove).not.toHaveBeenCalled()
    localDatabase(new Map())
    mock.remove.mockResolvedValueOnce({error:new Error('Access denied')})
    await expect(deleteWardrobePhoto('owner','piece')).rejects.toThrow('Access denied')
  })
  it('rejects nested or traversal-like paths',()=>{
    for(const id of ['','../other','a/b','a\\b','..','.'])expect(()=>wardrobePhotoPath('owner',id)).toThrow()
    expect(wardrobePhotoPath('owner','piece')).toBe('owner/piece')
  })
})
