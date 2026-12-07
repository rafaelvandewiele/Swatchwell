import {describe,expect,it} from 'vitest';
import {createClient} from '@supabase/supabase-js';
import {commitColourChange,readColourSnapshot,ColourSyncConflict,type ColourStore} from '@swatchwell/shared';

// These clients use only a disposable local Auth/Postgres/PostgREST stack.
describe.skipIf(process.env.SWATCHWELL_LOCAL_INTEGRATION!=='1')('local colour profile conditional writes',()=>{
  it('guards real JSONB and NULL updates across sessions without changing the wardrobe or another account',async()=>{
    const url=process.env.SWATCHWELL_LOCAL_URL!;
    expect(['localhost','127.0.0.1','[::1]']).toContain(new URL(url).hostname);
    const anon=process.env.SWATCHWELL_LOCAL_ANON_KEY!,service=process.env.SWATCHWELL_LOCAL_SERVICE_KEY!;
    expect(anon).toBeTruthy();expect(service).toBeTruthy();
    const options={auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}};
    const admin=createClient(url,service,options),first=createClient(url,anon,options),second=createClient(url,anon,options),other=createClient(url,anon,options);
    const email='colour-'+crypto.randomUUID()+'@example.com',password='LocalOnly-'+crypto.randomUUID()+'!';
    const created=await admin.auth.admin.createUser({email,password,email_confirm:true});
    expect(created.error).toBeNull();const id=created.data.user!.id;
    const otherEmail='colour-other-'+crypto.randomUUID()+'@example.com';
    const createdOther=await admin.auth.admin.createUser({email:otherEmail,password,email_confirm:true});
    expect(createdOther.error).toBeNull();
    for(const client of [first,second])expect((await client.auth.signInWithPassword({email,password})).error).toBeNull();
    expect((await other.auth.signInWithPassword({email:otherEmail,password})).error).toBeNull();
    const columns='user_id,color_profile,updated_at';
    function store(client:typeof first):ColourStore{return {
      async read(){
        const {data,error}=await client.from('user_style_data').select(columns).eq('user_id',id).maybeSingle();
        if(error)throw error;return readColourSnapshot(id,data);
      },
      async write(previous,value,revision){
        const changes={color_profile:value,updated_at:revision};
        if(previous.revision===null){
          const {data,error}=await client.from('user_style_data').insert({user_id:id,wardrobe:[],saved_outfits:[],...changes}).select(columns).maybeSingle();
          if(error?.code==='23505')return null;if(error)throw error;return readColourSnapshot(id,data);
        }
        const query=client.from('user_style_data').update(changes).eq('user_id',id).eq('updated_at',previous.revision);
        const guarded=previous.value===null?query.is('color_profile',null):query.eq('color_profile',JSON.stringify(previous.value));
        const {data,error}=await guarded.select(columns).maybeSingle();if(error)throw error;
        return data===null?null:readColourSnapshot(id,data);
      }
    };}
    const a=store(first),b=store(second);
    const initial=await a.read();expect(initial.value).toBeNull();
    const warm={profile:{undertone:'warm',value:'light'},analysis:{season:'spring'},updatedAt:'2026-12-01T00:00:00Z'};
    const cool={profile:{undertone:'cool',value:'deep'},analysis:{season:'winter'},updatedAt:'2026-12-02T00:00:00Z'};
    const saved=await commitColourChange(a,initial,warm);
    expect(saved.value).toEqual(warm);
    await expect(commitColourChange(b,initial,cool)).rejects.toBeInstanceOf(ColourSyncConflict);
    // A JSONB object with reordered keys matches; an unrelated wardrobe update
    // must not be discarded by the subsequent profile write.
    const wardrobe=[{id:'owned-shirt',name:'Oxford'}];
    const changedWardrobe=await second.from('user_style_data').update({wardrobe,updated_at:new Date(Date.parse(saved.revision!)+1).toISOString()}).eq('user_id',id).select('user_id').single();
    expect(changedWardrobe.error).toBeNull();
    const reordered={...saved,value:{updatedAt:warm.updatedAt,analysis:warm.analysis,profile:{value:'light',undertone:'warm'}}};
    const updated=await commitColourChange(a,reordered,cool);
    expect(updated.value).toEqual(cool);
    // Simulate a writer reusing the same row revision. The additional exact
    // JSONB filter must still reject the old value.
    const sameRevision=await second.from('user_style_data').update({color_profile:warm,updated_at:updated.revision!}).eq('user_id',id).select('user_id').single();
    expect(sameRevision.error).toBeNull();
    expect(await a.write(updated,null,new Date(Date.parse(updated.revision!)+1).toISOString())).toBeNull();
    expect((await a.read()).value).toEqual(warm);
    const reset=await commitColourChange(b,await b.read(),null);
    expect(reset.value).toBeNull();
    expect((await commitColourChange(a,reset,cool)).value).toEqual(cool);
    const privateRow=await first.from('user_style_data').select('wardrobe,color_profile').eq('user_id',id).single();
    expect(privateRow.error).toBeNull();expect(privateRow.data).toMatchObject({wardrobe,color_profile:cool});
    expect((await other.from('user_style_data').select('user_id').eq('user_id',id)).data).toEqual([]);
    const forbidden=await other.from('user_style_data').update({color_profile:null}).eq('user_id',id).select('user_id');
    expect(forbidden.error!==null||forbidden.data?.length===0).toBe(true);
    expect((await a.read()).value).toEqual(cool);
  },60000);
});
