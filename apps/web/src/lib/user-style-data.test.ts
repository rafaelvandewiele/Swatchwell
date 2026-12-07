import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {loadUserStyleData} from './user-style-data';
const mock=vi.hoisted(()=>{
  const maybeSingle=vi.fn(),insert=vi.fn(),getUser=vi.fn();
  const eq=vi.fn(()=>({maybeSingle}));
  const from=vi.fn(()=>({select:()=>({eq}),insert}));
  return {maybeSingle,insert,getUser,eq,from};
});
vi.mock('./supabase',()=>({supabase:{auth:{getUser:mock.getUser},from:mock.from}}));
const row={wardrobe:[{id:'cloud-shirt',name:'Oxford shirt'}],saved_outfits:[],color_profile:null};
beforeEach(()=>{
  vi.clearAllMocks();
  mock.getUser.mockResolvedValue({data:{user:{id:'account',email_confirmed_at:'confirmed'}},error:null});
  mock.maybeSingle.mockReset();mock.insert.mockReset();
  vi.stubGlobal('localStorage',{getItem:()=> 'done',setItem:vi.fn(),removeItem:vi.fn()});
});
afterEach(()=>vi.unstubAllGlobals());
describe('account style data on a new browser origin',()=>{
  it('uses the existing account row rather than initializing an empty wardrobe',async()=>{
    mock.maybeSingle.mockResolvedValue({data:row,error:null});
    expect(await loadUserStyleData()).toEqual({userId:'account',wardrobe:row.wardrobe,savedOutfits:[],colorProfile:null});
    expect(mock.insert).not.toHaveBeenCalled();
    expect(mock.eq).toHaveBeenCalledWith('user_id','account');
  });
  it('re-reads a concurrently created account row without overwriting it',async()=>{
    mock.maybeSingle.mockResolvedValueOnce({data:null,error:null}).mockResolvedValueOnce({data:row,error:null});
    mock.insert.mockResolvedValue({error:{code:'23505'}});
    expect((await loadUserStyleData())?.wardrobe).toEqual(row.wardrobe);
    expect(mock.insert).toHaveBeenCalledTimes(1);
    expect(mock.maybeSingle).toHaveBeenCalledTimes(2);
  });
  it('does not hide cloud wardrobe data when browser storage is blocked',async()=>{
    vi.stubGlobal('localStorage',{setItem:()=>{throw new Error('blocked')}});
    mock.maybeSingle.mockResolvedValue({data:row,error:null});
    expect((await loadUserStyleData())?.wardrobe).toEqual(row.wardrobe);
  });
  it('does not treat a failed cloud read or corrupt row as an empty wardrobe',async()=>{
    mock.maybeSingle.mockResolvedValueOnce({data:null,error:new Error('unavailable')}).mockResolvedValueOnce({data:{...row,wardrobe:null},error:null});
    await expect(loadUserStyleData()).rejects.toThrow('unavailable');
    await expect(loadUserStyleData()).rejects.toThrow('Invalid cloud style data.');
    expect(mock.insert).not.toHaveBeenCalled();
  });
});
