import {useCallback,useRef,useState,type Dispatch,type SetStateAction} from 'react';
import {ActivityIndicator,Keyboard,KeyboardAvoidingView,Platform,StyleSheet,Text,View} from 'react-native';
import {useRouter} from 'expo-router';
import type {GarmentStatus} from '@swatchwell/outfit-engine';
import NativePremiumGate from '../../components/NativePremiumGate';
import NativeRotationControls,{type NativeRotationDraft} from '../../components/NativeRotationControls';
import {NativeButton} from '../../components/NativeControls';
import Screen,{styles as shared} from '../../components/Screen';
import {loadNativeRotation,saveNativeGarmentStatus,saveNativeRepeatDays} from '../../lib/native-rotation-store';
import {sameNativeGarmentStatus,sameNativeRotationSetting,type NativeGarmentStatusRow,type NativeRepeatDays,type NativeRotationSetting,type NativeRotationSnapshot} from '../../lib/native-rotation-model';
import {useNativeAccount} from '../../lib/native-account';
import {useNativePremiumResource} from '../../lib/use-native-premium-resource';

const subtitle='Set what is ready to wear and give recently worn outfits a rest.';
const tables=['user_style_data','user_garment_statuses','user_outfit_rotation_settings'];
interface Draft extends NativeRotationDraft {originalStatus:NativeGarmentStatusRow|null;originalSetting:NativeRotationSetting|null}
const statusNames:Record<GarmentStatus,string>={available:'Available',laundry:'In the laundry',unavailable:'Unavailable',repair:'Being repaired'};
function valueLabel(value:GarmentStatus|NativeRepeatDays){return typeof value==='number'?value===0?'Off':value+' days':statusNames[value];}
function statusRow(snapshot:NativeRotationSnapshot,itemId:string|undefined){return snapshot.statuses.find(row=>row.itemId===itemId)??null;}
function matchesBaseline(draft:Draft,snapshot:NativeRotationSnapshot):boolean{
  return draft.kind==='repeat'?sameNativeRotationSetting(draft.originalSetting,snapshot.setting):
    snapshot.wardrobe.some(garment=>garment.item.id===draft.itemId)&&sameNativeGarmentStatus(draft.originalStatus,statusRow(snapshot,draft.itemId));
}
function currentValue(draft:Draft,snapshot:NativeRotationSnapshot){return draft.kind==='repeat'?snapshot.repeatDays:statusRow(snapshot,draft.itemId)?.status??'available';}

export default function OutfitRotationScreen(){
  const {account,plan,isCurrentAccount}=useNativeAccount();
  const owner=account&&isCurrentAccount(account.id)&&plan?.premium!==false?account.id:null;
  return <RotationFeature key={owner??'no-account'} owner={owner}/>;
}
function RotationFeature({owner}:{owner:string|null}){
  const {isCurrentAccount}=useNativeAccount();
  const [draft,setDraft]=useState<Draft|null>(null);
  const sequence=useRef(0);
  const update:Dispatch<SetStateAction<Draft|null>>=value=>{if(owner&&isCurrentAccount(owner))setDraft(value);};
  return <NativePremiumGate feature="Outfit rotation" description={subtitle}>{accountId=>
    <RotationContent key={accountId} accountId={accountId} draft={owner===accountId?draft:null} setDraft={update} nextKey={()=>++sequence.current}/>
  }</NativePremiumGate>;
}
function RotationContent({accountId,draft,setDraft,nextKey}:{accountId:string;draft:Draft|null;setDraft:Dispatch<SetStateAction<Draft|null>>;nextKey:()=>number}){
  const router=useRouter();
  const loader=useCallback((current:()=>boolean)=>loadNativeRotation(accountId,current),[accountId]);
  const resource=useNativePremiumResource(accountId,'outfit-rotation',loader,tables);
  const snapshot=resource.data;
  const disabled=!snapshot||resource.loading||resource.busy||resource.error;
  const present=draft?.kind!=='status'||Boolean(snapshot?.wardrobe.some(garment=>garment.item.id===draft.itemId));
  const changed=Boolean(draft&&snapshot&&!matchesBaseline(draft,snapshot));
  const completed=Boolean(draft?.reviewRequired&&snapshot&&present&&currentValue(draft,snapshot)===draft.value);
  const issue=changed?'changed':draft?.reviewRequired&&!resource.busy?'uncertain':null;
  function patchDraft(value:Partial<Draft>){setDraft(previous=>previous?.key===draft?.key&&previous?{...previous,...value}:previous);}
  function editStatus(itemId:string){
    if(disabled||draft||!snapshot)return;
    const garment=snapshot.wardrobe.find(entry=>entry.item.id===itemId);
    if(!garment)return;
    Keyboard.dismiss();
    const originalStatus=statusRow(snapshot,itemId),value=originalStatus?.status??'available';
    setDraft({key:nextKey(),kind:'status',itemId,name:garment.item.name,value,initialValue:value,originalStatus,originalSetting:null,open:true,reviewRequired:false});
  }
  function editRepeat(){
    if(disabled||draft||!snapshot)return;
    Keyboard.dismiss();
    setDraft({key:nextKey(),kind:'repeat',name:'Repeat preference',value:snapshot.repeatDays,initialValue:snapshot.repeatDays,originalSetting:snapshot.setting,originalStatus:null,open:true,reviewRequired:false});
  }
  function resume(){
    if(disabled||!draft||!snapshot||!present||completed)return;
    patchDraft({open:true,initialValue:currentValue(draft,snapshot),originalStatus:draft.kind==='status'?statusRow(snapshot,draft.itemId):null,
      originalSetting:draft.kind==='repeat'?snapshot.setting:null,reviewRequired:false});
  }
  async function save(){
    if(disabled||!draft||!snapshot||changed||draft.reviewRequired||draft.value===draft.initialValue)return;
    const target=draft;
    await resource.mutate(async(latest,current)=>{
      if(!matchesBaseline(target,latest))throw new Error('Your outfit preferences changed.');
      patchDraft({reviewRequired:true});
      if(target.kind==='repeat')await saveNativeRepeatDays(accountId,latest,target.value as NativeRepeatDays,current);
      else await saveNativeGarmentStatus(accountId,latest,target.itemId!,target.value as GarmentStatus,current);
      if(current())setDraft(previous=>previous?.key===target.key?null:previous);
      return target.kind==='repeat'?'Your repeat preference is saved.':'Garment availability is saved.';
    });
  }
  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':'height'}>
    <Screen eyebrow="Swatchwell Premium" title="Keep your wardrobe in rotation." subtitle={subtitle}
      refreshing={resource.loading} onRefresh={resource.busy?undefined:()=>void resource.reload()}>
      {resource.error&&<View style={shared.card}>
        <Text accessibilityRole="alert" style={styles.error}>Your latest wardrobe and rotation preferences could not be loaded. Editing is paused until a successful refresh.</Text>
        <NativeButton secondary label="Reload rotation preferences" disabled={resource.busy||resource.loading} onPress={()=>void resource.reload()}/>
      </View>}
      {resource.notice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{resource.notice}</Text>}
      {resource.loading&&!snapshot&&<View style={shared.card}><ActivityIndicator color="#243247"/><Text style={shared.body}>Loading your wardrobe and rotation preferences…</Text></View>}
      {draft&&!snapshot&&<Text style={shared.body}>Your draft is kept while the latest account data is checked.</Text>}
      {draft&&!draft.open&&snapshot&&<View style={shared.card}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Your choice is kept here.</Text>
        <Text style={shared.cardTitle}>{draft.name}</Text>
        <Text style={shared.body}>Latest loaded value: {valueLabel(currentValue(draft,snapshot))}. Your choice: {valueLabel(draft.value)}.</Text>
        {!present?<Text accessibilityRole="alert" style={styles.error}>This piece is no longer in your wardrobe. Close the draft to choose another piece.</Text>:
          <Text style={shared.body}>{completed?'Your chosen value is now saved. You can close the draft and keep it.':'Review the updated values below before continuing. A previous change may already be saved.'}</Text>}
        {completed?<NativeButton label="Keep saved value and close draft" disabled={disabled} onPress={()=>setDraft(null)}/>:
          <NativeButton secondary label="Continue with the latest value" disabled={disabled||!present} onPress={resume}/>}
        <NativeButton secondary label="Open draft" disabled={resource.busy} onPress={()=>patchDraft({open:true})}/>
      </View>}
      {snapshot&&<NativeRotationControls snapshot={snapshot} draft={draft} disabled={disabled} loading={resource.loading} busy={resource.busy} error={resource.error}
        issue={issue} completed={completed} onEditStatus={editStatus} onEditRepeat={editRepeat}
        onStatusChange={value=>{if(!resource.busy&&!draft?.reviewRequired)patchDraft({value});}}
        onRepeatChange={value=>{if(!resource.busy&&!draft?.reviewRequired)patchDraft({value});}}
        onSave={()=>void save()} onCancel={()=>{if(!resource.busy)setDraft(null);}} onReload={()=>void resource.reload()}
        onReview={()=>{if(!resource.busy)patchDraft({open:false});}}/>}
      <NativeButton secondary label="Find an outfit" disabled={resource.busy||Boolean(draft)} onPress={()=>router.navigate('/(tabs)/outfits')}/>
      <NativeButton secondary label="Manage wear history" disabled={resource.busy||Boolean(draft)} onPress={()=>router.navigate('/(tabs)/wear-history')}/>
      <Text style={shared.body}>Availability affects new outfit suggestions and the weekly planner. Your saved outfits and wear history remain available. Return to this screen or pull down to refresh changes made on another device.</Text>
    </Screen>
  </KeyboardAvoidingView>;
}
const styles=StyleSheet.create({flex:{flex:1},error:{fontSize:14,lineHeight:21,color:'#9B3C32'},notice:{fontSize:14,lineHeight:21,color:'#243247'}});
