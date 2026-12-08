import {describe,expect,it} from 'vitest';
import {presetInput,readVersionedStyleProfiles,requireStyleProfileRevision,validateVersionedStyleProfile,type StyleProfile} from '@swatchwell/outfit-engine';
import {readNativeProfiles,sameNativeProfile,validateSavedNativeProfile} from './native-profile-model';

const profile:StyleProfile={...presetInput('smart','Work',true),id:'work',user_id:'owner',
  preferred_colours:['#20334a','#ffffff'],excluded_item_ids:['visible-piece','removed-piece']};

describe('native style profile snapshots',()=>{
  it('distinguishes an empty collection from malformed, foreign or inconsistent rows',()=>{
    expect(readNativeProfiles([],'owner')).toEqual([]);
    expect(readNativeProfiles([profile],'owner')).toEqual([profile]);
    for(const rows of [null,undefined,{},[profile,{...profile,id:'foreign',user_id:'other'}],
      [profile,{...profile,id:'bad',name:' '}],[profile,profile],[profile,{...profile,id:'another-default'}]]){
      expect(()=>readNativeProfiles(rows,'owner')).toThrow();
    }
    expect(()=>readNativeProfiles([profile],'')).toThrow();
  });
  it('compares observed changes by account, identity and normalized preference sets',()=>{
    const reordered={...profile,name:' Work ',preferred_colours:['#FFF','#20334a'],
      preferred_categories:[...profile.preferred_categories].reverse(),excluded_item_ids:[...profile.excluded_item_ids].reverse()};
    expect(sameNativeProfile(profile,reordered)).toBe(true);
    expect(reordered.excluded_item_ids).toEqual(['removed-piece','visible-piece']);
    expect(profile.excluded_item_ids).toEqual(['visible-piece','removed-piece']);
    for(const patch of [{id:'other'},{user_id:'other'},{name:'Weekend'},{is_default:false},
      {formality:'formal' as const},{preferred_categories:[]},{preferred_colours:[]},{excluded_item_ids:['visible-piece']}]){
      expect(sameNativeProfile(profile,{...profile,...patch})).toBe(false);
    }
    expect(sameNativeProfile(profile,undefined)).toBe(false);
    expect(sameNativeProfile(null,undefined)).toBe(true);
  });
  it('requires the saved account, edited id and every intended field',()=>{
    expect(validateSavedNativeProfile(profile,'owner',profile,'work')).toEqual(profile);
    expect(validateSavedNativeProfile({...profile,id:'new'},'owner',profile,null).id).toBe('new');
    for(const result of [null,{...profile,user_id:'other'},{...profile,id:'wrong'},
      {...profile,is_default:false},{...profile,name:'Unexpected'},{...profile,preferred_categories:[]},
      {...profile,preferred_colours:[]},{...profile,formality:'sport'},{...profile,excluded_item_ids:['visible-piece']}]){
      expect(()=>validateSavedNativeProfile(result,'owner',profile,'work')).toThrow();
    }
  });
  it('keeps exclusions for absent wardrobe items in detached normalized profiles',()=>{
    const [copy]=readNativeProfiles([profile],'owner');
    expect(copy.excluded_item_ids).toEqual(['visible-piece','removed-piece']);
    copy.excluded_item_ids.push('newly-excluded');
    expect(profile.excluded_item_ids).toEqual(['visible-piece','removed-piece']);
  });
  it('requires server revisions for mutation snapshots and rejects stale acknowledgements',()=>{
    const versioned={...profile,revision:0};
    expect(readVersionedStyleProfiles([versioned],1,'owner')).toEqual([versioned]);
    expect(requireStyleProfileRevision(versioned)).toBe(0);
    expect(()=>readVersionedStyleProfiles([profile],1,'owner')).toThrow('revision unavailable');
    for(const revision of [-1,0.5,2147483648,'0',null])expect(()=>readVersionedStyleProfiles([{...profile,revision}],1,'owner')).toThrow();
    expect(sameNativeProfile(versioned,{...versioned,revision:1})).toBe(false);
    expect(sameNativeProfile(versioned,profile)).toBe(false);
    expect(validateVersionedStyleProfile({...versioned,revision:1},'owner',profile,versioned).revision).toBe(1);
    expect(validateVersionedStyleProfile({...versioned,id:'new'},'owner',profile,null).revision).toBe(0);
    expect(()=>validateVersionedStyleProfile(versioned,'owner',profile,versioned)).toThrow('revision could not be confirmed');
    expect(()=>validateVersionedStyleProfile({...versioned,revision:2},'owner',profile,versioned)).toThrow('revision could not be confirmed');
  });
});
