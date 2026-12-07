import {beforeEach,describe,expect,it,vi} from 'vitest';
import {REMOVED_WARDROBE_PHOTO_KEY} from '@swatchwell/shared';
const storage=vi.hoisted(()=>({sign:vi.fn(),from:vi.fn()}));
vi.mock('./supabase',()=>({supabase:{storage:{from:storage.from}}}));
import {loadNativeWardrobePhotos} from './wardrobe-photos';

beforeEach(()=>{vi.clearAllMocks();storage.from.mockReturnValue({createSignedUrls:storage.sign});storage.sign.mockReset();});
describe('native private garment photos',()=>{
  it('only accepts signed results for requested owner-owned paths',async()=>{
    storage.sign.mockResolvedValue({data:[
      {path:'account-a/shirt',signedUrl:'https://example.invalid/signed-shirt'},
      {path:'account-b/shirt',signedUrl:'https://example.invalid/foreign'},
      {path:'account-a/deleted',signedUrl:'https://example.invalid/deleted'},
    ],error:null});
    expect(await loadNativeWardrobePhotos('account-a',[
      {id:'shirt',imageKey:'account-b/shirt'},
      {id:'deleted',imageKey:REMOVED_WARDROBE_PHOTO_KEY},
      {id:'../secret'},
    ])).toEqual({shirt:'https://example.invalid/signed-shirt'});
    expect(storage.from).toHaveBeenCalledWith('wardrobe-photos');
    expect(storage.sign).toHaveBeenCalledWith(['account-a/shirt'],3600);
  });
  it('continues past a failed signing batch without requesting arbitrary paths',async()=>{
    storage.sign.mockResolvedValueOnce({data:null,error:new Error('unavailable')})
      .mockResolvedValueOnce({data:[{path:'account-a/item40',signedUrl:'https://example.invalid/photo'}],error:null});
    const items=Array.from({length:41},(_,index)=>({id:'item'+index}));
    expect(await loadNativeWardrobePhotos('account-a',items)).toEqual({item40:'https://example.invalid/photo'});
    expect(storage.sign.mock.calls[0][0]).toHaveLength(40);
    expect(storage.sign.mock.calls[1][0]).toHaveLength(1);
  });
  it('does not contact storage for an empty or invalid collection',async()=>{
    expect(await loadNativeWardrobePhotos('../other',[{id:'piece'}])).toEqual({});
    expect(await loadNativeWardrobePhotos('account-a',[])).toEqual({});
    expect(storage.sign).not.toHaveBeenCalled();
  });
});
