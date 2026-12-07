import {beforeEach,describe,expect,it,vi} from 'vitest';
import {generateOutfits,presetInput,reconcileFavouriteOutfits,type StyleProfile} from '@swatchwell/outfit-engine';
import type {ClothingItem} from '@swatchwell/shared';
vi.mock('./native-premium',()=>({verifyNativePremium:vi.fn()}));
import {verifyNativePremium} from './native-premium';
import {buildNativeOutfitSuggestions,loadNativeOutfitPreferences,type NativeOutfitPreferences} from './native-outfit-profiles';

const accountId='owner';
const formal:StyleProfile={...presetInput('formal','Formal',true),id:'formal',user_id:accountId};
const sport:StyleProfile={...presetInput('sport','Sport'),id:'sport',user_id:accountId};
const wardrobe:ClothingItem[]=[
  {id:'shirt',name:'Oxford',category:'shirt',color:'#20334a'},
  {id:'tee',name:'T-shirt',category:'tshirt',color:'#20334a'},
  {id:'knit',name:'Knitwear',category:'sweater',color:'#aaaaaa'},
  {id:'pants',name:'Trousers',category:'pants',color:'#cccccc'},
  {id:'shoes',name:'Shoes',category:'shoes',color:'#654321'},
];
const ready:Extract<NativeOutfitPreferences,{status:'ready'}>={status:'ready',profiles:[formal,sport],unavailable:new Set()};
const verify=vi.mocked(verifyNativePremium);
type Result={data:unknown;error:Error|null;count:number|null};
function fixture(premium=true){
  const results:{profiles:Result;availability:Result}={
    profiles:{data:[formal,sport],error:null,count:2},
    availability:{data:[{user_id:accountId,item_id:'shirt',status:'laundry'},{user_id:accountId,item_id:'pants',status:'available'}],error:null,count:2},
  };
  const profiles={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),order:vi.fn(async()=>results.profiles)};
  const availability={select:vi.fn().mockReturnThis(),eq:vi.fn(async()=>results.availability)};
  const client={from:vi.fn((table:string)=>{
    if(table==='user_style_profiles')return profiles;
    if(table==='user_garment_statuses')return availability;
    throw new Error('Unexpected table');
  })};
  const verified={client,plan:{role:'user',premium},token:'test-token'} as unknown as Awaited<ReturnType<typeof verifyNativePremium>>;
  verify.mockResolvedValue(verified);
  return {profiles,availability,client,verified,results};
}
beforeEach(()=>vi.resetAllMocks());

describe('native outfit preference loading',()=>{
  it('does not request Premium data for a verified Free account',async()=>{
    const source=fixture(false);
    expect(await loadNativeOutfitPreferences(accountId,()=>true)).toEqual({status:'free'});
    expect(verify).toHaveBeenCalledExactlyOnceWith(accountId);
    expect(source.client.from).not.toHaveBeenCalled();
  });
  it('loads exact-owner profiles and statuses and verifies access after reading',async()=>{
    const source=fixture();
    expect(await loadNativeOutfitPreferences(accountId,()=>true)).toEqual({status:'ready',profiles:[formal,sport],unavailable:new Set(['shirt'])});
    expect(source.profiles.eq).toHaveBeenCalledExactlyOnceWith('user_id',accountId);
    expect(source.availability.eq).toHaveBeenCalledExactlyOnceWith('user_id',accountId);
    expect(source.profiles.select).toHaveBeenCalledWith(expect.stringContaining('user_id'),{count:'exact'});
    expect(source.availability.select).toHaveBeenCalledWith('user_id,item_id,status',{count:'exact'});
    expect(verify.mock.calls).toEqual([[accountId],[accountId]]);
  });
  it('drops all previously read Premium data if access was revoked during the request',async()=>{
    const source=fixture();
    verify.mockResolvedValueOnce(source.verified).mockResolvedValueOnce({...source.verified,plan:{role:'user',premium:false}});
    expect(await loadNativeOutfitPreferences(accountId,()=>true)).toEqual({status:'free'});
  });
  it('rejects auth or plan failures instead of treating them as Free',async()=>{
    const source=fixture();
    verify.mockRejectedValueOnce(new Error('Account changed.'));
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('Account changed');
    verify.mockRejectedValueOnce(new Error('Account plan unavailable.'));
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('Account plan unavailable');
    expect(source.client.from).not.toHaveBeenCalled();
    verify.mockResolvedValueOnce(source.verified).mockRejectedValueOnce(new Error('Final account changed.'));
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('Final account changed');
  });
  it('rejects an invalidated scope before queries and after late read or verification results',async()=>{
    const source=fixture();
    await expect(loadNativeOutfitPreferences(accountId,()=>false)).rejects.toThrow('Account changed');
    expect(verify).not.toHaveBeenCalled();
    let active=true;
    verify.mockImplementationOnce(async()=>{active=false;return source.verified;});
    await expect(loadNativeOutfitPreferences(accountId,()=>active)).rejects.toThrow('Account changed');
    expect(source.client.from).not.toHaveBeenCalled();
    active=true;
    source.profiles.order.mockImplementationOnce(async()=>{active=false;return source.results.profiles;});
    await expect(loadNativeOutfitPreferences(accountId,()=>active)).rejects.toThrow('Account changed');
    active=true;
    verify.mockResolvedValueOnce(source.verified).mockImplementationOnce(async()=>{active=false;return source.verified;});
    await expect(loadNativeOutfitPreferences(accountId,()=>active)).rejects.toThrow('Account changed');
  });
  it('fails on malformed, foreign, duplicate or unrecognized availability records',async()=>{
    const source=fixture();
    const valid={user_id:accountId,item_id:'shirt',status:'laundry'};
    for(const data of [null,[null],[{...valid,user_id:'other'}],[{...valid,item_id:''}],
      [{...valid,item_id:123}],[{...valid,status:'unknown'}],[valid,valid]]){
      source.results.availability={data,count:Array.isArray(data)?data.length:0,error:null};
      await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow();
    }
  });
  it('fails on foreign profiles, query errors or incomplete result sets',async()=>{
    const source=fixture();
    source.results.profiles={data:[{...formal,user_id:'other'}],count:1,error:null};
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow();
    source.results.profiles={data:[],count:0,error:new Error('Profile query failed')};
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('Profile query failed');
    source.results.profiles={data:[formal],count:2,error:null};
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('completely loaded');
    source.results.profiles={data:[formal],count:1,error:null};
    source.results.availability={data:[],count:0,error:new Error('Availability query failed')};
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('Availability query failed');
    for(const count of [1,null]){
      source.results.availability={data:[],count,error:null};
      await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('completely loaded');
    }
  });
});

describe('native outfits with saved style profiles',()=>{
  it('preserves ordinary Free generation, including its limit and seasonal scores',()=>{
    const many=[...wardrobe,...Array.from({length:15},(_,index)=>({...wardrobe[3],id:'pants-'+index}))];
    const expected=generateOutfits(many,{limit:10,requireCompleteLayers:true,season:'winter'});
    const actual=buildNativeOutfitSuggestions(many,'winter',{status:'free'},formal.id);
    expect(actual).toEqual({outfits:expected,profile:null,state:'ready',availableCount:many.length});
    expect(actual.outfits).toHaveLength(10);
  });
  it('distinguishes default, explicit preference and deliberately no profile',()=>{
    expect(buildNativeOutfitSuggestions(wardrobe,undefined,ready,null).profile).toBe(formal);
    const explicit=buildNativeOutfitSuggestions(wardrobe,undefined,ready,sport.id);
    expect(explicit.profile).toBe(sport);
    expect(explicit.outfits[0].items.some(item=>item.id==='tee')).toBe(true);
    expect(buildNativeOutfitSuggestions(wardrobe,undefined,ready,'').profile).toBeNull();
    const noDefault={...ready,profiles:[{...sport,is_default:false}]};
    expect(buildNativeOutfitSuggestions(wardrobe,undefined,noDefault,null).profile).toBeNull();
  });
  it('blocks unavailable preferences and a deleted explicit choice without falling back',()=>{
    const unavailable=buildNativeOutfitSuggestions(wardrobe,undefined,{status:'unavailable'},'');
    expect(unavailable).toEqual({outfits:[],profile:null,state:'preferences-unavailable',availableCount:0});
    const missing=buildNativeOutfitSuggestions(wardrobe,undefined,ready,'deleted');
    expect(missing.state).toBe('missing-profile');
    expect(missing.outfits).toEqual([]);
    expect(missing.profile).toBeNull();
  });
  it('filters availability even with no profile and preserves the harmonies of ranked outfits',()=>{
    const unavailable={...ready,unavailable:new Set(['shirt'])};
    const plain=buildNativeOutfitSuggestions(wardrobe,undefined,unavailable,'');
    expect(plain.state).toBe('ready');
    expect(plain.availableCount).toBe(4);
    expect(plain.outfits.every(outfit=>outfit.items.every(item=>item.id!=='shirt'))).toBe(true);
    const baseline=generateOutfits(wardrobe,{limit:10,requireCompleteLayers:true});
    const profiled=buildNativeOutfitSuggestions(wardrobe,undefined,ready,sport.id);
    for(const outfit of profiled.outfits)expect(outfit.harmony).toEqual(baseline.find(candidate=>candidate.id===outfit.id)?.harmony);
  });
  it('distinguishes an incomplete wardrobe from no matches caused by preferences or availability',()=>{
    expect(buildNativeOutfitSuggestions(wardrobe.filter(item=>item.id!=='shoes'),undefined,ready,'').state).toBe('incomplete');
    const excluded={...ready,profiles:[{...formal,excluded_item_ids:['shoes']}]};
    expect(buildNativeOutfitSuggestions(wardrobe,undefined,excluded,null)).toMatchObject({state:'no-matches',outfits:[],availableCount:4});
    expect(buildNativeOutfitSuggestions(wardrobe,undefined,{...ready,unavailable:new Set(['knit'])},'').state).toBe('no-matches');
  });
  it('does not mutate source wardrobes, preferences or favourites when filtering suggestions',()=>{
    const source=structuredClone(wardrobe);
    const profile={...formal,excluded_item_ids:['shirt']};
    const preferences={...ready,profiles:[profile],unavailable:new Set(['tee'])};
    const saved=generateOutfits(source,{limit:10,requireCompleteLayers:true}).map(outfit=>({outfit}));
    const before=structuredClone({source,profile,saved});
    const result=buildNativeOutfitSuggestions(source,undefined,preferences,null);
    expect(result.state).toBe('no-matches');
    expect(result.availableCount).toBe(3);
    expect({source,profile,saved}).toEqual(before);
    expect([...preferences.unavailable]).toEqual(['tee']);
    expect(reconcileFavouriteOutfits(saved,source)).toEqual(saved);
  });
});
