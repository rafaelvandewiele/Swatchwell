import {useCallback,useRef,useState,type Dispatch,type SetStateAction} from 'react';
import {ActivityIndicator,Modal,StyleSheet,Text,View} from 'react-native';
import {useRouter} from 'expo-router';
import {PRESETS,PROFILE_LIMIT,presetInput,type Preset,type ProfileInput,type StyleProfile} from '@swatchwell/outfit-engine';
import NativePremiumGate from '../../components/NativePremiumGate';
import NativeProfileEditor,{FORMALITY_LABELS} from '../../components/NativeProfileEditor';
import {NativeButton} from '../../components/NativeControls';
import Screen,{styles as shared} from '../../components/Screen';
import {loadNativeProfiles,saveNativeProfile,deleteNativeProfile} from '../../lib/native-profile-store';
import {sameNativeProfile} from '../../lib/native-profile-model';
import {useNativePremiumResource} from '../../lib/use-native-premium-resource';
import {useNativeAccount} from '../../lib/native-account';

const subtitle='Create preferences for the different ways you dress, using the clothes you already own.';
const tables=['user_style_profiles','user_style_data'];
const presetLabels:Record<Preset,string>={everyday:'Everyday',school:'School / work',smart:'Smart casual',formal:'Formal',sport:'Sport'};
interface Editor {key:number;original:StyleProfile|null;defaultId:string|null;initial:ProfileInput;draft:ProfileInput;colour:string;open:boolean;reviewRequired:boolean}

export default function StyleProfilesScreen(){
  const {account,plan,isCurrentAccount}=useNativeAccount();
  // Keep the draft in memory during a temporary access-check failure, while
  // the gate unmounts all private UI. A different owner or confirmed free plan
  // resets this keyed subtree immediately; there is no device draft storage.
  const owner=account&&isCurrentAccount(account.id)&&plan?.premium!==false?account.id:null;
  return <ProfilesFeature key={owner??'no-account'} owner={owner}/>;
}

function ProfilesFeature({owner}:{owner:string|null}){
  const {isCurrentAccount}=useNativeAccount();
  const [editor,setEditor]=useState<Editor|null>(null);
  const sequence=useRef(0);
  const updateEditor:Dispatch<SetStateAction<Editor|null>>=value=>{
    if(owner&&isCurrentAccount(owner))setEditor(value);
  };
  return <NativePremiumGate feature="Style profiles" description={subtitle}>{accountId=>
    <ProfilesContent key={accountId} accountId={accountId} editor={owner===accountId?editor:null}
      setEditor={updateEditor} nextEditorKey={()=>++sequence.current}/>
  }</NativePremiumGate>;
}

function ProfilesContent({accountId,editor,setEditor,nextEditorKey}:{accountId:string;editor:Editor|null;setEditor:Dispatch<SetStateAction<Editor|null>>;nextEditorKey:()=>number}){
  const router=useRouter();
  const loader=useCallback((current:()=>boolean)=>loadNativeProfiles(accountId,current),[accountId]);
  const resource=useNativePremiumResource(accountId,'style-profiles',loader,tables);
  const [deleteTarget,setDeleteTarget]=useState<StyleProfile|null>(null);
  const editorOpen=editor?.open??false,reviewRequired=editor?.reviewRequired??false;
  const profiles=resource.data?.profiles??[];
  const defaultId=profiles.find(profile=>profile.is_default)?.id??null;
  const defaultChanged=Boolean(editor?.draft.is_default&&editor.defaultId!==defaultId);
  const disabled=!resource.data||resource.loading||resource.busy||resource.error;
  const actionsDisabled=disabled||Boolean(editor)||Boolean(deleteTarget);
  const deleteChanged=Boolean(deleteTarget&&!sameNativeProfile(deleteTarget,profiles.find(profile=>profile.id===deleteTarget.id)));

  function start(preset:Preset='everyday'){
    if(actionsDisabled||profiles.length>=PROFILE_LIMIT)return;
    const initial=presetInput(preset,presetLabels[preset],!profiles.some(profile=>profile.is_default));
    setEditor({key:nextEditorKey(),original:null,defaultId,initial,draft:initial,colour:'',open:true,reviewRequired:false});
  }
  function edit(profile:StyleProfile){
    if(actionsDisabled||profile.user_id!==accountId)return;
    replaceEditor(profile);
  }
  function replaceEditor(profile:StyleProfile){
    if(disabled||profile.user_id!==accountId||!sameNativeProfile(profile,profiles.find(value=>value.id===profile.id)))return;
    const {id:_id,user_id:_owner,revision:_revision,...initial}=profile;
    setEditor({key:nextEditorKey(),original:profile,defaultId,initial,draft:initial,colour:'',open:true,reviewRequired:false});
  }
  function patchEditor(value:Partial<Editor>){setEditor(previous=>previous?.key===editor?.key&&previous?{...previous,...value}:previous);}
  function closeEditor(){if(!resource.busy)setEditor(null);}
  async function save(input:ProfileInput){
    if(disabled||!editor||reviewRequired||(input.is_default&&editor.defaultId!==defaultId))return;
    const original=editor.original;
    await resource.mutate(async(snapshot,current)=>{
      // Set before sending so a gate interruption also requires review on
      // return. Only a confirmed response from this active scope clears it.
      patchEditor({reviewRequired:true});
      if(original&&!sameNativeProfile(original,snapshot.profiles.find(profile=>profile.id===original.id)))throw new Error('Profile changed.');
      if(!original&&snapshot.profiles.length>=PROFILE_LIMIT)throw new Error('Profile limit reached.');
      if(input.is_default&&(snapshot.profiles.find(profile=>profile.is_default)?.id??null)!==editor.defaultId)throw new Error('Default profile changed.');
      await saveNativeProfile(accountId,input,original,editor.defaultId,current);
      if(current())setEditor(null);
      return 'Style profile saved to your account.';
    });
  }
  async function remove(){
    if(disabled||!deleteTarget||deleteChanged)return;
    const target=deleteTarget;
    await resource.mutate(async(snapshot,current)=>{
      try{
        if(!sameNativeProfile(target,snapshot.profiles.find(profile=>profile.id===target.id)))throw new Error('Profile changed.');
        await deleteNativeProfile(accountId,target,current);
        return 'Style profile deleted.';
      }finally{
        // A transport failure may follow a committed delete. Close the
        // confirmation and require a fresh selection after reconciliation.
        if(current())setDeleteTarget(null);
      }
    });
  }

  return <>
    <Screen eyebrow="Swatchwell Premium" title="Dress for the occasion." subtitle={subtitle}
      refreshing={resource.loading} onRefresh={resource.busy?undefined:()=>void resource.reload()}>
      <View style={shared.card}>
        <View style={styles.heading}><Text accessibilityRole="header" style={shared.cardTitle}>Your style profiles</Text><Text style={styles.count}>{profiles.length} / {PROFILE_LIMIT}</Text></View>
        <Text style={shared.body}>Choose a saved profile in Outfits or your weekly planner. Your profiles are shared with the website.</Text>
        <NativeButton label="New profile" disabled={actionsDisabled||profiles.length>=PROFILE_LIMIT} onPress={()=>start()}/>
        {profiles.length>=PROFILE_LIMIT&&<Text style={shared.body}>You have reached the {PROFILE_LIMIT}-profile limit. Edit or remove an existing profile to make room.</Text>}
      </View>
      {editor&&!editorOpen&&<View style={shared.card}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Your draft is kept here.</Text>
        <Text style={shared.body}>Review the saved profiles below. Return to your draft to continue or discard it.</Text>
        <NativeButton label="Return to draft" disabled={resource.busy} onPress={()=>patchEditor({reviewRequired:false,open:true})}/>
      </View>}
      {resource.error&&<View style={shared.card}>
        <Text accessibilityRole="alert" style={styles.error}>The latest profiles could not be loaded. Editing is paused until a successful refresh.</Text>
        <NativeButton secondary label="Reload profiles" disabled={resource.busy||resource.loading} onPress={()=>void resource.reload()}/>
      </View>}
      {resource.notice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{resource.notice}</Text>}
      {resource.loading&&!resource.data&&<View style={shared.card}><ActivityIndicator color="#243247"/><Text style={shared.body}>Loading your profiles and wardrobe…</Text></View>}
      {!resource.loading&&!resource.error&&resource.data&&profiles.length===0&&<View style={shared.card}>
        <Text style={shared.cardTitle}>A profile for every part of your week.</Text><Text style={shared.body}>Start with a template or create your own preferences.</Text>
      </View>}
      {profiles.map(profile=><View key={profile.id} style={shared.card}>
        <View style={styles.heading}><Text accessibilityRole="header" style={[styles.profileName,styles.flex]}>{profile.name}</Text>
          {profile.is_default&&<Text style={styles.badge}>Default</Text>}</View>
        <Text style={shared.body}>{FORMALITY_LABELS[profile.formality]} · {profile.preferred_categories.length} preferred categories · {profile.excluded_item_ids.length} excluded pieces</Text>
        {profile.preferred_colours.length>0&&<View style={styles.colours}>{profile.preferred_colours.map(hex=><View key={hex} style={styles.colour}>
          <View style={[styles.swatch,{backgroundColor:hex}]}/><Text style={styles.hex}>{hex.toUpperCase()}</Text>
        </View>)}</View>}
        <View style={styles.actions}>
          <NativeButton style={styles.flex} secondary label="Edit profile" accessibilityLabel={'Edit profile '+profile.name} disabled={actionsDisabled} onPress={()=>edit(profile)}/>
          <NativeButton style={styles.flex} secondary label="Delete" accessibilityLabel={'Delete profile '+profile.name} disabled={actionsDisabled} onPress={()=>setDeleteTarget(profile)}/>
        </View>
      </View>)}
      {!editor&&<View style={shared.card}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Start from a template</Text>
        {PRESETS.map(preset=><NativeButton key={preset} secondary label={presetLabels[preset]} disabled={actionsDisabled||profiles.length>=PROFILE_LIMIT} onPress={()=>start(preset)}/>)}
      </View>}
      <NativeButton secondary label="Open outfits" disabled={resource.busy||Boolean(editor)} onPress={()=>router.navigate('/(tabs)/outfits')}/>
      <NativeButton secondary label="Open weekly planner" disabled={resource.busy||Boolean(editor)} onPress={()=>router.navigate('/(tabs)/planner')}/>
      <Text style={shared.body}>Preferences affect new suggestions. Pinned outfits, worn days and your wardrobe stay in place. Pull down to refresh changes made on another device.</Text>
    </Screen>
    {editor&&<NativeProfileEditor key={editor.key} visible={editorOpen} original={editor.original} initial={editor.initial} draft={editor.draft} colour={editor.colour}
      profiles={profiles} wardrobe={resource.data?.wardrobe??[]} busy={resource.busy} loading={resource.loading} error={resource.error} reviewRequired={reviewRequired} defaultChanged={defaultChanged} onConfirmDefault={()=>{if(!disabled)patchEditor({defaultId});}}
      onSave={input=>void save(input)} onCancel={closeEditor} onReload={()=>void resource.reload()} onReviewSaved={()=>patchEditor({open:false})} onReplaceWithSaved={replaceEditor}
      onPatch={value=>setEditor(previous=>previous?.key===editor.key?{...previous,draft:{...previous.draft,...value}}:previous)}
      onColourChange={colour=>patchEditor({colour})}/>}
    <Modal visible={Boolean(deleteTarget)} transparent animationType="none" onRequestClose={()=>{if(!resource.busy)setDeleteTarget(null);}}>
      <View style={styles.overlay}><View style={[shared.card,styles.dialog]} accessibilityViewIsModal>
        <Text accessibilityRole="header" style={shared.cardTitle}>Delete this style profile?</Text>
        <Text style={styles.profileName}>{deleteTarget?.name}</Text>
        <Text style={shared.body}>Your wardrobe, saved outfits and planned days are kept.</Text>
        {(deleteChanged||resource.error)&&<Text accessibilityRole="alert" style={styles.error}>This profile changed or could not be verified. Close this message and review the refreshed list before deleting.</Text>}
        <NativeButton label={resource.busy?'Deleting…':'Delete profile'} disabled={disabled||deleteChanged} onPress={()=>void remove()}/>
        <NativeButton secondary label="Cancel" disabled={resource.busy} onPress={()=>setDeleteTarget(null)}/>
      </View></View>
    </Modal>
  </>;
}

const styles=StyleSheet.create({
  heading:{flexDirection:'row',alignItems:'center',gap:12,justifyContent:'space-between'},
  flex:{flex:1,minWidth:0},
  count:{fontSize:12,color:'#756B5C',fontVariant:['tabular-nums']},
  profileName:{fontSize:19,lineHeight:26,color:'#243247',fontWeight:'600'},
  badge:{fontSize:11,fontWeight:'600',color:'#55745D',backgroundColor:'#EEF2E9',paddingHorizontal:9,paddingVertical:6,borderRadius:4},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:10},
  colours:{flexDirection:'row',flexWrap:'wrap',gap:10},
  colour:{flexDirection:'row',alignItems:'center',gap:6},
  swatch:{width:20,height:20,borderRadius:4,borderWidth:1,borderColor:'#DED9CE'},
  hex:{fontSize:11,color:'#756B5C'},
  notice:{fontSize:14,lineHeight:21,color:'#55745D'},
  error:{fontSize:14,lineHeight:21,color:'#9B3C32'},
  overlay:{flex:1,justifyContent:'center',padding:24,backgroundColor:'rgba(19,29,39,.45)'},
  dialog:{width:'100%',maxWidth:480,alignSelf:'center'},
});
