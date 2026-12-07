import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import {useRouter} from 'expo-router';
import NativeOutfitCard from '../../components/NativeOutfitCard';
import {readNativeStyleData} from '../../lib/native-style-data';
import {loadNativeWardrobePhotos} from '../../lib/wardrobe-photos';
import type { ClothingItem } from '@swatchwell/shared';
import { generateOutfits, reconcileFavouriteOutfits, type OutfitRecommendation } from '@swatchwell/outfit-engine';
import type { ColorSeason } from '@swatchwell/color-engine';
import { saveFavouriteChange } from '../../lib/favourite-sync';
import { useNativeStyleRefresh } from '../../lib/use-native-style-refresh';
import Screen, { styles } from '../../components/Screen';
import { supabase } from '../../lib/supabase';

export default function OutfitsScreen() {
  const router=useRouter();
  const loadVersion = useRef(0);
  const [photos,setPhotos]=useState<Record<string,string>>({});
  const [wardrobe, setWardrobe] = useState<ClothingItem[]>([]);
  const [rawFavourites,setRawFavourites]=useState<unknown[]>([]);
  const [season,setSeason]=useState<ColorSeason|undefined>(undefined);
  const [ready,setReady]=useState(false);
  const [saving,setSaving]=useState(false);
  const owner=useRef<string|null>(null);
  const saveBusy=useRef(false);
  const savedOutfits=useMemo(()=>reconcileFavouriteOutfits(rawFavourites,wardrobe,season),[rawFavourites,wardrobe,season]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const generatedOutfits = useMemo(() => {
    try {
      return generateOutfits(wardrobe, { limit: 10, requireCompleteLayers:true, ...(season?{season}:{}) });
    } catch {
      return [];
    }
  }, [wardrobe,season]);

  const loadData = useCallback(async () => {
    if(saveBusy.current)return;
    const client = supabase;
    const requestVersion = ++loadVersion.current;
    const isCurrent = () => requestVersion === loadVersion.current;

    if (!client) {
      setError('Supabase is not configured.');
      setUserId(null);
      setWardrobe([]);setPhotos({});
      setRawFavourites([]);setSeason(undefined);setReady(false);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);setReady(false);

      const {data:sessionData,error:sessionError}=await client.auth.getSession();
      if(sessionError)throw sessionError;
      const { data: { user }, error: authError } = sessionData.session?await client.auth.getUser():{data:{user:null},error:null};
      if (authError) throw authError;
      if (!isCurrent()) return;

      const verified=user?.email_confirmed_at?user.id:null;
      if(owner.current!==verified){owner.current=verified;setWardrobe([]);setPhotos({});setRawFavourites([]);setSeason(undefined);}
      setUserId(verified);

      if (!user||!verified) {
        setWardrobe([]);setPhotos({});
        setRawFavourites([]);setSeason(undefined);setReady(false);
        setError('');
        return;
      }

      const { data, error: dataError } = await client
        .from('user_style_data')
        .select('wardrobe, saved_outfits, color_profile')
        .eq('user_id', user.id)
        .maybeSingle();

      if (dataError) throw dataError;
      if (!isCurrent()) return;

      const parsed=readNativeStyleData(data);
      const mapped=parsed.wardrobe.map(garment=>garment.item);
      const photoUrls=await loadNativeWardrobePhotos(user.id,parsed.wardrobe.map(garment=>({id:garment.item.id,imageKey:garment.imageKey})));
      if(!isCurrent())return;

      const { data: { user: latestUser }, error: latestAuthError } =
        await client.auth.getUser();

      if (latestAuthError) throw latestAuthError;
      if (!isCurrent() || latestUser?.id !== user.id || !latestUser.email_confirmed_at || owner.current!==user.id) return;

      setWardrobe(mapped);setPhotos(photoUrls);
      setRawFavourites(parsed.savedOutfits);
      setSeason(parsed.analysis?.season);
      setReady(Boolean(data));
      setError('');
    } catch {
      if (isCurrent()) {
        setError('Your outfits could not be synchronised. Please try again.');
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  useEffect(()=>{
    let active=true;
    let timer:ReturnType<typeof setTimeout>|undefined;
    void loadData();
    const auth=supabase?.auth.onAuthStateChange((_event,session)=>{
      if(!active)return;
      const next=session?.user.email_confirmed_at?session.user.id:null;
      if(next===owner.current)return;
      owner.current=next;
      loadVersion.current++;
      saveBusy.current=false;
      setSaving(false);setReady(false);setUserId(next);setWardrobe([]);setPhotos({});setRawFavourites([]);setSeason(undefined);setError('');setLoading(Boolean(next));
      if(timer!==undefined)clearTimeout(timer);
      if(next)timer=setTimeout(()=>{if(active)void loadData();},0);
    });
    return()=>{active=false;owner.current=null;loadVersion.current++;if(timer!==undefined)clearTimeout(timer);auth?.data.subscription.unsubscribe();};
  },[loadData]);

  useNativeStyleRefresh(userId,loadData,loading||saving);

  async function toggleSaved(outfit:OutfitRecommendation){
    const id=userId;
    if(!id||owner.current!==id||!ready||loading||saveBusy.current)return;
    const exists=savedOutfits.some(entry=>entry.outfit.id===outfit.id);
    const version=loadVersion.current;
    const current=()=>owner.current===id&&loadVersion.current===version;
    saveBusy.current=true;setSaving(true);
    try{
      const merged=await saveFavouriteChange(id,{outfitId:outfit.id,entry:exists?null:{outfit}});
      if(current()){setRawFavourites(merged);setError('');}
    }catch{if(current())Alert.alert('Save error','Your favourite outfit could not be saved. Refresh and try again.');}
    finally{if(current()){saveBusy.current=false;setSaving(false);}}
  }

  function renderOutfit(outfit:OutfitRecommendation,section='suggested'){
    return <NativeOutfitCard key={section+':'+outfit.id} outfit={outfit} photos={photos} saved={savedOutfits.some(entry=>entry.outfit.id===outfit.id)} disabled={!ready||loading||saving} onToggle={()=>void toggleSaved(outfit)}/>;
  }

  return (
    <Screen
      eyebrow="Made for your wardrobe"
      title="Outfits"
      subtitle="Discover combinations from the clothes you already own."
      onRefresh={userId&&!saving?()=>void loadData():undefined}
      refreshing={Boolean(userId&&loading)}
    >
      {error ? <Text style={styles.body}>{error}</Text> : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Your next outfit</Text>
        <Text style={styles.body}>
          {loading
            ? 'Loading your wardrobe...'
            : !userId ? 'Sign in with your existing Swatchwell account.'
            : error&&!ready ? 'Your cloud wardrobe could not be loaded. Refresh and try again.'
            : wardrobe.length === 0
              ? 'Your account wardrobe is empty. Add clothes in Wardrobe to get started.'
              : generatedOutfits.length === 0
                ? 'Add a shirt, T-shirt or polo, a sweater, trousers and shoes to generate a complete outfit.'
                : `${generatedOutfits.length} combinations generated from your ${wardrobe.length} garments.`}
        </Text>

        <Pressable
          onPress={() => void loadData()}
          disabled={loading||saving}
          style={{ paddingVertical: 10 }}
        >
          <Text style={{ color: '#243B53', fontWeight: '600' }}>
            Refresh outfits
          </Text>
        </Pressable>
      </View>

      {!userId&&!loading&&<Pressable accessibilityRole="button" style={{minHeight:48,backgroundColor:'#243247',borderRadius:6,justifyContent:'center',alignItems:'center'}} onPress={()=>router.navigate('/(tabs)/account')}><Text style={{color:'#FFFFFF',fontWeight:'600'}}>Sign in</Text></Pressable>}
      {generatedOutfits.map(outfit=>renderOutfit(outfit))}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          Saved outfits ({savedOutfits.length})
        </Text>
        {savedOutfits.length === 0 ? (
          <Text style={styles.body}>
            Your favourite combinations will appear here.
          </Text>
        ) : null}
      </View>

      {ready&&rawFavourites.length>savedOutfits.length&&<Text style={styles.body}>Some saved outfits are unavailable because their garments are missing or incomplete. Your saved data has not been deleted.</Text>}
      {savedOutfits.map(({ outfit }) => renderOutfit(outfit,'saved'))}
    </Screen>
  );
}
