import {describe,it,expect} from 'vitest';
import {REMOVED_WARDROBE_PHOTO_KEY} from '@swatchwell/shared';
import {normalizeNativeWardrobe,nativePhotoPaths,readNativeStyleData,sortNativeOutfitLayers,readNativeColourAnalysis} from './native-style-data';
const shirt={id:'shirt-1',name:'Oxford',category:'Shirts',color:'#abcdef',imageKey:'account-a/shirt-1',pattern:'striped',extraColors:['#ffffff','bad!']};
describe('native cloud snapshot',()=>{
  it('uses the existing account wardrobe and maps valid garments without changing stored data',()=>{
    const row={wardrobe:[shirt,shirt,{...shirt,id:'../unsafe'}, {...shirt,id:'invalid',category:'unknown'}],saved_outfits:[{outfit:{id:'saved'}}],color_profile:null};
    const result=readNativeStyleData(row);
    expect(result.wardrobe).toHaveLength(1);
    expect(result.wardrobe[0].item).toMatchObject({id:'shirt-1',name:'Oxford',category:'shirt',pattern:'striped'});
    expect(result.wardrobe[0].item.extraColors).toHaveLength(1);
    expect(result.savedOutfits).toEqual(row.saved_outfits);
    expect(row.wardrobe).toHaveLength(4);
  });
  it('distinguishes an empty account from a corrupt response',()=>{
    expect(readNativeStyleData(null)).toEqual({wardrobe:[],savedOutfits:[],analysis:null});
    expect(()=>readNativeStyleData({wardrobe:null,saved_outfits:[]})).toThrow('Invalid cloud style data');
    expect(()=>readNativeStyleData({wardrobe:[],saved_outfits:null})).toThrow();
  });
  it('never signs a foreign or removed image path',()=>{
    expect([...nativePhotoPaths('account-a',[
      {id:'shirt-1',imageKey:'account-b/private'},
      {id:'deleted',imageKey:REMOVED_WARDROBE_PHOTO_KEY},
      {id:'../secret',imageKey:'anything'},
    ])]).toEqual([['account-a/shirt-1','shirt-1']]);
    expect(nativePhotoPaths('../foreign',[{id:'valid'}]).size).toBe(0);
  });
  it('recomputes the colour analysis from valid saved answers',()=>{
    const result=readNativeColourAnalysis({profile:{undertone:'warm',value:'light',chroma:'clear',contrast:'low'},analysis:{season:'winter'}});
    expect(result?.season).toBe('spring');
    expect(readNativeColourAnalysis({profile:{undertone:'invalid'}})).toBeNull();
  });
  it('sorts outfit layers from coat down to shoes without mutating input',()=>{
    const pieces=normalizeNativeWardrobe([
      {...shirt,id:'shoes',category:'Shoes'},{...shirt,id:'pants',category:'Trousers'},
      shirt,{...shirt,id:'sweater',category:'Sweaters'},{...shirt,id:'coat',category:'Outerwear'},
    ]).map(garment=>garment.item);
    expect(sortNativeOutfitLayers(pieces).map(item=>item.id)).toEqual(['coat','sweater','shirt-1','pants','shoes']);
    expect(pieces[0].id).toBe('shoes');
  });
});
