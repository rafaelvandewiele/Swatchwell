import {beforeEach,describe,expect,it,vi} from 'vitest';
import {generateOutfits,outfitSignature,presetInput,reconcileFavouriteOutfits,type StyleProfile} from '@swatchwell/outfit-engine';
import type {ClothingItem} from '@swatchwell/shared';
vi.mock('./native-premium',()=>({verifyNativePremium:vi.fn()}));
vi.mock('./native-rotation-store',()=>({loadNativeRotationData:vi.fn()}));
vi.mock('./native-wear-store',()=>({loadNativeOutfitWear:vi.fn()}));
import {verifyNativePremium} from './native-premium';
import {loadNativeRotationData} from './native-rotation-store';
import {loadNativeOutfitWear} from './native-wear-store';
import type {NativeOutfitWear} from './native-wear-model';
import {buildNativeOutfitPreview,buildNativeOutfitSuggestions,loadNativeOutfitPreferences,type NativeOutfitPreferences} from './native-outfit-profiles';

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
const ready:Extract<NativeOutfitPreferences,{status:'ready'}>={status:'ready',profiles:[formal,sport],unavailable:new Set(),repeatDays:7,history:[],historyRevision:12};
const verify=vi.mocked(verifyNativePremium);
const rotation=vi.mocked(loadNativeRotationData),wear=vi.mocked(loadNativeOutfitWear);
type Result={data:unknown;error:Error|null;count:number|null};
function fixture(premium=true){
  const results:{profiles:Result}={
    profiles:{data:[formal,sport],error:null,count:2},
  };
  const profiles={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),order:vi.fn(async()=>results.profiles)};
  const client={from:vi.fn((table:string)=>{
    if(table==='user_style_profiles')return profiles;
    throw new Error('Unexpected table');
  })};
  const verified={client,accountId,plan:{role:'user',premium},token:'test-token'} as unknown as Awaited<ReturnType<typeof verifyNativePremium>>;
  verify.mockResolvedValue(verified);
  rotation.mockResolvedValue({accountId,statuses:[
    {id:'shirt-status',userId:accountId,itemId:'shirt',status:'laundry',updatedAt:'2026-12-07T12:00:00Z'},
    {id:'pants-status',userId:accountId,itemId:'pants',status:'available',updatedAt:'2026-12-07T12:00:00Z'},
  ],setting:null,repeatDays:7});
  wear.mockResolvedValue({revision:12,rows:[]});
  return {profiles,client,verified,results};
}
beforeEach(()=>vi.resetAllMocks());

describe('native outfit preference loading',()=>{
  it('does not request Premium data for a verified Free account',async()=>{
    const source=fixture(false);
    expect(await loadNativeOutfitPreferences(accountId,()=>true)).toEqual({status:'free'});
    expect(verify).toHaveBeenCalledExactlyOnceWith(accountId,expect.any(Function));
    expect(source.client.from).not.toHaveBeenCalled();
    expect(rotation).not.toHaveBeenCalled();
    expect(wear).not.toHaveBeenCalled();
  });
  it('loads exact-owner profiles and statuses and verifies access after reading',async()=>{
    const source=fixture();
    expect(await loadNativeOutfitPreferences(accountId,()=>true)).toEqual({...ready,unavailable:new Set(['shirt'])});
    expect(source.profiles.eq).toHaveBeenCalledExactlyOnceWith('user_id',accountId);
    expect(source.profiles.select).toHaveBeenCalledWith(expect.stringContaining('user_id'),{count:'exact'});
    expect(rotation).toHaveBeenCalledExactlyOnceWith(source.verified,accountId,expect.any(Function));
    expect(wear).toHaveBeenCalledExactlyOnceWith(source.verified,accountId,expect.any(Function));
    expect(verify.mock.calls).toEqual([[accountId,expect.any(Function)],[accountId,expect.any(Function)]]);
  });
  it('drops all previously read Premium data if access was revoked during the request',async()=>{
    const source=fixture();
    verify.mockResolvedValueOnce(source.verified).mockResolvedValueOnce({...source.verified,plan:{role:'user',premium:false}});
    expect(await loadNativeOutfitPreferences(accountId,()=>true)).toEqual({status:'free'});
    wear.mockRejectedValueOnce(new Error('Wear access revoked'));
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
  it('fails closed when the strict rotation or complete outfit-history loader fails',async()=>{
    fixture();
    rotation.mockRejectedValueOnce(new Error('Availability rows incomplete'));
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('Availability rows incomplete');
    wear.mockRejectedValueOnce(new Error('Outfit history revision changed'));
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('Outfit history revision changed');
    rotation.mockResolvedValueOnce({accountId,statuses:[],setting:null,repeatDays:0});
    wear.mockRejectedValueOnce(new Error('History unavailable'));
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('History unavailable');
  });
  it('fails on foreign profiles, query errors or incomplete result sets',async()=>{
    const source=fixture();
    source.results.profiles={data:[{...formal,user_id:'other'}],count:1,error:null};
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow();
    source.results.profiles={data:[],count:0,error:new Error('Profile query failed')};
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('Profile query failed');
    source.results.profiles={data:[formal],count:2,error:null};
    await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('completely loaded');
    for(const count of [2,null]){
      source.results.profiles={data:[formal],count,error:null};
      await expect(loadNativeOutfitPreferences(accountId,()=>true)).rejects.toThrow('completely loaded');
    }
  });
});

describe('native outfits with saved style profiles',()=>{
  it('preserves ordinary Free generation, including its limit and seasonal scores',()=>{
    const many=[...wardrobe,...Array.from({length:15},(_,index)=>({...wardrobe[3],id:'pants-'+index}))];
    const expected=generateOutfits(many,{limit:10,requireCompleteLayers:true,season:'winter'});
    const actual=buildNativeOutfitSuggestions(many,'winter',{status:'free'},formal.id);
    expect(actual).toEqual({outfits:expected,profile:null,state:'ready',availableCount:many.length,recentExcluded:0});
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
    expect(unavailable).toEqual({outfits:[],profile:null,state:'preferences-unavailable',availableCount:0,recentExcluded:0});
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

const candidateDate='2026-12-07';
const event=(itemIds:string[],wornOn=candidateDate,index=1):NativeOutfitWear=>({
  id:'00000000-0000-4000-8000-'+String(index).padStart(12,'0'),item_ids:[...itemIds],outfit_name:'Worn outfit',worn_on:wornOn,created_at:'2026-12-07T12:00:00Z',
});

describe('native recent-outfit rotation',()=>{
  it('uses the entire 50-candidate Premium pool before taking the first 10 remaining suggestions',()=>{
    const many=[...wardrobe,...Array.from({length:35},(_,index)=>({...wardrobe[3],id:'pants-'+index}))];
    const ranked=generateOutfits(many,{limit:50,requireCompleteLayers:true});
    const history=ranked.slice(0,10).map((outfit,index)=>event(outfit.items.map(item=>item.id),candidateDate,index+1));
    const result=buildNativeOutfitSuggestions(many,undefined,{...ready,history},'',{candidateDate});
    expect(ranked).toHaveLength(50);
    expect(result).toMatchObject({state:'ready',recentExcluded:10,availableCount:many.length});
    expect(result.outfits).toEqual(ranked.slice(10,20));
  });
  it('compares exact outfit sets, including reordered/repeated history IDs, and leaves individual garment usage alone',()=>{
    const baseline=buildNativeOutfitSuggestions(wardrobe,undefined,ready,'',{candidateDate});
    const ids=baseline.outfits[0].items.map(item=>item.id);
    const history=[event([...ids].reverse().concat(ids[0]))];
    const result=buildNativeOutfitSuggestions(wardrobe,undefined,{...ready,history},'',{candidateDate});
    expect(result.recentExcluded).toBe(1);
    expect(result.outfits).toEqual(baseline.outfits.slice(1));
    // Separate one-piece outfit rows do not imply that a complete outfit was
    // worn together. Garment events are never an input to this generation path.
    const separate=ids.map((itemId,index)=>event([itemId],candidateDate,index+1));
    expect(buildNativeOutfitSuggestions(wardrobe,undefined,{...ready,history:separate},'',{candidateDate}).outfits).toEqual(baseline.outfits);
  });
  it('honours all saved windows, Off, exact boundary days and a deterministic generation date',()=>{
    const baseline=buildNativeOutfitSuggestions(wardrobe,undefined,ready,'',{candidateDate});
    const ids=baseline.outfits[0].items.map(item=>item.id);
    const before=(days:number)=>new Date(Date.parse(candidateDate+'T00:00:00Z')-days*86400000).toISOString().slice(0,10);
    for(const repeatDays of [7,14,30] as const){
      expect(buildNativeOutfitSuggestions(wardrobe,undefined,{...ready,repeatDays,history:[event(ids,before(repeatDays))]},'',{candidateDate}).outfits).toEqual(baseline.outfits);
      expect(buildNativeOutfitSuggestions(wardrobe,undefined,{...ready,repeatDays,history:[event(ids,before(repeatDays-1))]},'',{candidateDate}).recentExcluded).toBe(1);
    }
    expect(buildNativeOutfitSuggestions(wardrobe,undefined,{...ready,repeatDays:0,history:[event(ids)]},'',{candidateDate}).outfits).toEqual(baseline.outfits);
    expect(buildNativeOutfitSuggestions(wardrobe,undefined,{...ready,history:[event(ids)]},'',{candidateDate:'2026-12-14'}).outfits).toEqual(baseline.outfits);
    expect(()=>buildNativeOutfitSuggestions(wardrobe,undefined,ready,'',{candidateDate:'2026-02-30'})).toThrow('valid outfit generation date');
  });
  it('distinguishes all recent repeats from unavailable layers and never removes saved favourites',()=>{
    const baseline=buildNativeOutfitSuggestions(wardrobe,'winter',ready,'',{candidateDate});
    const history=baseline.outfits.map((outfit,index)=>event(outfit.items.map(item=>item.id),candidateDate,index+1));
    const preferences={...ready,history};
    const favourites=baseline.outfits.map(outfit=>({outfit}));
    const before=structuredClone({wardrobe,preferences,favourites});
    expect(buildNativeOutfitSuggestions(wardrobe,'winter',preferences,'',{candidateDate})).toMatchObject({
      state:'recent-repeats',outfits:[],recentExcluded:baseline.outfits.length,availableCount:wardrobe.length,
    });
    expect(buildNativeOutfitSuggestions(wardrobe,'winter',{...preferences,unavailable:new Set(['shoes'])},'',{candidateDate}).state).toBe('no-matches');
    expect(reconcileFavouriteOutfits(favourites,wardrobe,'winter')).toEqual(favourites);
    expect({wardrobe,preferences,favourites}).toEqual(before);
  });
  it('allows the unavailable override only when there is no applied profile',()=>{
    const preferences={...ready,unavailable:new Set(['shoes'])};
    expect(buildNativeOutfitSuggestions(wardrobe,undefined,preferences,'',{candidateDate,includeUnavailable:true}).state).toBe('ready');
    for(const selection of [null,formal.id]){
      expect(buildNativeOutfitSuggestions(wardrobe,undefined,preferences,selection,{candidateDate,includeUnavailable:true})).toMatchObject({state:'no-matches',availableCount:4});
    }
  });
});

describe('native one-off style previews',()=>{
  it('previews the explicit style without changing active/default profile state or ranking scores',()=>{
    const preferences={...ready,profiles:structuredClone(ready.profiles)};
    const before=structuredClone(preferences);
    const active=buildNativeOutfitSuggestions(wardrobe,'winter',preferences,null,{candidateDate});
    const expected=buildNativeOutfitSuggestions(wardrobe,'winter',preferences,sport.id,{candidateDate});
    const preview=buildNativeOutfitPreview(wardrobe,'winter',preferences,sport.id,candidateDate);
    expect(preview.profile?.id).toBe(sport.id);
    expect(preview.outfits).toEqual(expected.outfits.slice(0,1));
    expect(preview.outfits[0].harmony).toEqual(expected.outfits[0].harmony);
    expect(preview.outfits[0].items.some(item=>item.id==='tee')).toBe(true);
    expect(buildNativeOutfitSuggestions(wardrobe,'winter',preferences,null,{candidateDate})).toEqual(active);
    expect(preferences).toEqual(before);
  });
  it('always uses available pieces and the same recent-outfit exclusions, even with no profile',()=>{
    const preferences={...ready,unavailable:new Set(['shoes'])};
    expect(buildNativeOutfitSuggestions(wardrobe,undefined,preferences,'',{candidateDate,includeUnavailable:true}).state).toBe('ready');
    expect(buildNativeOutfitPreview(wardrobe,undefined,preferences,'',candidateDate)).toMatchObject({state:'no-matches',outfits:[]});
    const baseline=buildNativeOutfitSuggestions(wardrobe,undefined,ready,sport.id,{candidateDate});
    const repeated={...ready,history:[event(baseline.outfits[0].items.map(item=>item.id))]};
    const result=buildNativeOutfitPreview(wardrobe,undefined,repeated,sport.id,candidateDate);
    expect(result.recentExcluded).toBe(1);
    expect(result.outfits).toEqual(baseline.outfits.slice(1,2));
    expect(outfitSignature(result.outfits[0].items.map(item=>item.id))).not.toBe(outfitSignature(repeated.history[0].item_ids));
  });
  it('blocks absent/deleted selections and unverified Premium data instead of falling back',()=>{
    expect(buildNativeOutfitPreview(wardrobe,undefined,ready,'deleted',candidateDate)).toMatchObject({state:'missing-profile',outfits:[],profile:null});
    expect(buildNativeOutfitPreview(wardrobe,undefined,{status:'unavailable'},'',candidateDate)).toMatchObject({state:'preferences-unavailable',outfits:[]});
    expect(buildNativeOutfitPreview(wardrobe,undefined,{status:'free'},formal.id,candidateDate)).toMatchObject({state:'preferences-unavailable',outfits:[]});
    expect(buildNativeOutfitPreview(wardrobe,undefined,ready,'',candidateDate).profile).toBeNull();
  });
});
