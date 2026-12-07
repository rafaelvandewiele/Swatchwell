import {useCallback,useRef,useState,type Dispatch,type SetStateAction} from 'react';
import {ActivityIndicator,Keyboard,KeyboardAvoidingView,Modal,Platform,ScrollView,StyleSheet,Text,View} from 'react-native';
import {useRouter} from 'expo-router';
import type {GarmentWearEvent} from '@swatchwell/outfit-engine';
import NativePremiumGate from '../../components/NativePremiumGate';
import NativeWearEditor,{type NativeWearDraft} from '../../components/NativeWearEditor';
import NativeWearRecords from '../../components/NativeWearRecords';
import {NativeButton} from '../../components/NativeControls';
import Screen,{styles as shared} from '../../components/Screen';
import {loadNativeWear,mutateNativeWear,type NativeWearSnapshot} from '../../lib/native-wear-store';
import {completedNativeWearDraft,isNativeWearDate,localNativeWearDate,sameNativeOutfitWear,sameNativeGarmentWear,validateNativeWearInput,type NativeOutfitWear,type NativeWearInput,type NativeWearCommand,type NativeWearResult} from '../../lib/native-wear-model';
import {secureNativeId} from '../../lib/native-uuid';
import {useNativePremiumResource} from '../../lib/use-native-premium-resource';
import {useNativeAccount} from '../../lib/native-account';

const subtitle='A personal record of your outfits and the pieces you return to.';
const tables=['user_style_data','user_garment_wear_events','user_outfit_wear_events'];
type Kind='outfit'|'garment';
type Confirmation={revision:number}&({kind:'outfit';entry:NativeOutfitWear}|{kind:'garment';entry:GarmentWearEvent}|{kind:'reset';count:number});
function copyInput(input:NativeWearInput):NativeWearInput{return {...input,itemIds:[...input.itemIds]};}
function confirmationMatches(target:Confirmation,snapshot:NativeWearSnapshot|null):boolean{
  if(!snapshot||target.revision!==snapshot.revision)return false;
  if(target.kind==='outfit')return sameNativeOutfitWear(target.entry,snapshot.outfits.find(entry=>entry.id===target.entry.id));
  if(target.kind==='garment')return sameNativeGarmentWear(target.entry,snapshot.garments.find(entry=>entry.id===target.entry.id));
  return target.count===snapshot.garments.length;
}
function outcomeMessage(result:NativeWearResult,success:string):string{
  if(result.status==='applied')return success+(result.legacyPreserved?' Older garment dates were kept because their origin is unknown. Review garment records to correct them separately.':'');
  if(result.status==='plannerLinked')return 'This outfit belongs to your Weekly Planner. Undo its worn marker there before changing or removing the record.';
  return 'Your wear history changed. Review the refreshed records before trying again.';
}

export default function WearHistoryScreen(){
  const {account,plan,isCurrentAccount}=useNativeAccount();
  const owner=account&&isCurrentAccount(account.id)&&plan?.premium!==false?account.id:null;
  return <WearHistoryFeature key={owner??'no-account'} owner={owner}/>;
}
function WearHistoryFeature({owner}:{owner:string|null}){
  const {isCurrentAccount}=useNativeAccount();
  const [draft,setDraft]=useState<NativeWearDraft|null>(null);
  const [kind,setKind]=useState<Kind>('outfit');
  const sequence=useRef(0);
  const updateDraft:Dispatch<SetStateAction<NativeWearDraft|null>>=value=>{if(owner&&isCurrentAccount(owner))setDraft(value);};
  const choose=(value:Kind)=>{if(owner&&isCurrentAccount(owner))setKind(value);};
  return <NativePremiumGate feature="Wear history" description={subtitle}>{accountId=>
    <WearHistoryContent key={accountId} accountId={accountId} draft={owner===accountId?draft:null} setDraft={updateDraft}
      kind={kind} chooseKind={choose} nextDraftKey={()=>++sequence.current}/>
  }</NativePremiumGate>;
}
function WearHistoryContent({accountId,draft,setDraft,kind,chooseKind,nextDraftKey}:{accountId:string;draft:NativeWearDraft|null;setDraft:Dispatch<SetStateAction<NativeWearDraft|null>>;kind:Kind;chooseKind:(kind:Kind)=>void;nextDraftKey:()=>number}){
  const router=useRouter();
  const loader=useCallback((current:()=>boolean)=>loadNativeWear(accountId,current),[accountId]);
  const resource=useNativePremiumResource(accountId,'wear-history',loader,tables);
  const [confirmation,setConfirmation]=useState<Confirmation|null>(null);
  const [notice,setNotice]=useState('');
  const [plannerLinked,setPlannerLinked]=useState(false);
  const [legacy,setLegacy]=useState(false);
  const [reviewKey,setReviewKey]=useState(0);
  const snapshot=resource.data;
  const disabled=!snapshot||resource.loading||resource.busy||resource.error;
  const actionsDisabled=disabled||Boolean(draft)||Boolean(confirmation);
  const latestOriginal=draft?.kind==='move'?snapshot?.outfits.find(entry=>entry.id===draft.original?.id):undefined;
  const draftChanged=Boolean(draft?.kind==='move'&&snapshot&&(draft.revision!==snapshot.revision||!sameNativeOutfitWear(draft.original!,latestOriginal)));
  const completed=completedNativeWearDraft(draft,snapshot);
  const existingGarmentDay=draft?.kind==='garment'&&draft.submitted&&snapshot?.garments.some(entry=>entry.item_id===draft.submitted!.itemIds[0]&&entry.worn_on===draft.submitted!.wornOn);
  const confirmChanged=Boolean(confirmation&&!confirmationMatches(confirmation,snapshot));
  function patchDraft(value:Partial<NativeWearDraft>){setDraft(previous=>previous?.key===draft?.key&&previous?{...previous,...value}:previous);}
  function clearMessages(){setNotice('');setPlannerLinked(false);setLegacy(false);}
  function requestRemoval(target:Confirmation){
    if(actionsDisabled)return;
    Keyboard.dismiss();setConfirmation(target);
  }
  function showResult(result:NativeWearResult){
    setPlannerLinked(result.status==='plannerLinked');
    setLegacy(result.status==='applied'&&result.legacyPreserved);
  }
  function start(value:Kind){
    if(actionsDisabled||!snapshot)return;
    clearMessages();chooseKind(value);
    const input={wornOn:localNativeWearDate(),name:'',itemIds:[]};
    setDraft({key:nextDraftKey(),kind:value,input,initial:copyInput(input),original:null,revision:snapshot.revision,entryId:null,submitted:null,open:true,reviewRequired:false,problem:null});
  }
  function move(entry:NativeOutfitWear){
    if(actionsDisabled||!snapshot)return;
    clearMessages();
    const input={wornOn:entry.worn_on,name:entry.outfit_name??'',itemIds:[...entry.item_ids]};
    setDraft({key:nextDraftKey(),kind:'move',input,initial:copyInput(input),original:entry,revision:snapshot.revision,entryId:entry.id,submitted:null,open:true,reviewRequired:false,problem:null});
  }
  function reviewSaved(){
    if(!draft||resource.busy)return;
    chooseKind(draft.kind==='garment'?'garment':'outfit');setReviewKey(value=>value+1);patchDraft({open:false});
  }
  function closeSaved(){
    if(disabled||!completed||!draft)return;
    chooseKind(draft.kind==='garment'?'garment':'outfit');setReviewKey(value=>value+1);setDraft(null);clearMessages();
  }
  function resumeDraft(){
    if(disabled||!draft||!snapshot||completed||(draft.kind==='move'&&!latestOriginal))return;
    clearMessages();
    patchDraft({open:true,revision:snapshot.revision,original:draft.kind==='move'?latestOriginal!:null,submitted:null,reviewRequired:false,problem:null});
  }
  async function save(){
    if(disabled||!draft||draft.reviewRequired||draftChanged||completed||!snapshot)return;
    const target=draft;
    const input=target.kind==='move'?copyInput(target.input):validateNativeWearInput(target.input,snapshot.wardrobe);
    if(!input||!isNativeWearDate(input.wornOn)||(target.kind==='garment'&&input.itemIds.length!==1)||
      (target.kind==='move'&&input.wornOn===target.original?.worn_on))return;
    let entryId=target.entryId;
    if(target.kind==='outfit'){
      try{entryId??=secureNativeId();}
      catch{setNotice('Secure outfit recording is unavailable in this device build. Your draft is kept here.');return;}
    }
    const command:NativeWearCommand=target.kind==='outfit'?{action:'outfit_add',entryId:entryId!,itemIds:[...input.itemIds],name:input.name||null,wornOn:input.wornOn}:
      target.kind==='garment'?{action:'manual_add',itemIds:[input.itemIds[0]],wornOn:input.wornOn}:{action:'outfit_move',entryId:target.original!.id,wornOn:input.wornOn};
    clearMessages();
    await resource.mutate(async(currentSnapshot,current)=>{
      if(target.kind==='move'&&(target.revision!==currentSnapshot.revision||!sameNativeOutfitWear(target.original!,currentSnapshot.outfits.find(entry=>entry.id===target.original!.id))))throw new Error('Wear history changed.');
      // Keep the command identity before sending: losing an acknowledgment
      // never creates a fresh outfit ID or triggers an automatic retry.
      patchDraft({entryId,submitted:copyInput(input),reviewRequired:true,problem:'uncertain'});
      const result=await mutateNativeWear(accountId,currentSnapshot,command,current);
      if(current()){
        showResult(result);
        if(result.status==='applied')setDraft(previous=>previous?.key===target.key?null:previous);
        else patchDraft({problem:result.status});
      }
      return outcomeMessage(result,target.kind==='move'?'Outfit date saved.':target.kind==='garment'?'Garment wear date saved.':'Outfit wear saved.');
    });
  }
  async function confirm(){
    if(disabled||!confirmation||confirmChanged)return;
    const target=confirmation;
    const command:NativeWearCommand=target.kind==='reset'?{action:'garment_reset'}:{action:target.kind==='outfit'?'outfit_remove':'garment_remove',entryId:target.entry.id};
    clearMessages();
    await resource.mutate(async(currentSnapshot,current)=>{
      try{
        if(!confirmationMatches(target,currentSnapshot))throw new Error('Wear history changed.');
        const result=await mutateNativeWear(accountId,currentSnapshot,command,current);
        if(current())showResult(result);
        return outcomeMessage(result,target.kind==='reset'?'Garment wear records reset. Outfit records and planner markers were kept.':target.kind==='outfit'?'Outfit wear record removed.':'Garment wear record removed.');
      }finally{if(current())setConfirmation(null);}
    });
  }
  const confirmName=confirmation?.kind==='outfit'?confirmation.entry.outfit_name||'Recorded outfit':confirmation?.kind==='garment'
    ?snapshot?.wardrobe.find(garment=>garment.item.id===confirmation.entry.item_id)?.item.name||'Piece no longer in wardrobe':null;
  return <>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':'height'}>
      <Screen eyebrow="Swatchwell Premium" title="Worn, remembered." subtitle={subtitle}
        refreshing={resource.loading} onRefresh={resource.busy?undefined:()=>void resource.reload()}>
        {resource.error&&<View style={shared.card}>
          <Text accessibilityRole="alert" style={styles.error}>Your latest history and wardrobe could not be loaded. Editing is paused until a successful refresh.</Text>
          <NativeButton secondary label="Reload wear history" disabled={resource.busy||resource.loading} onPress={()=>void resource.reload()}/>
        </View>}
        {(notice||resource.notice)&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice||resource.notice}</Text>}
        {plannerLinked&&!draft?.open&&<NativeButton secondary label="Open Weekly Planner" disabled={resource.busy} onPress={()=>router.navigate('/(tabs)/planner')}/>}
        {legacy&&<NativeButton secondary label="Review garment records" onPress={()=>{chooseKind('garment');setReviewKey(value=>value+1);}}/>}
        {resource.loading&&!snapshot&&<View style={shared.card}><ActivityIndicator color="#243247"/><Text style={shared.body}>Loading your complete wear history…</Text></View>}
        {draft&&!draft.open&&<View style={shared.card}>
          <Text accessibilityRole="header" style={shared.cardTitle}>Your draft is kept here.</Text>
          <Text style={shared.body}>{completed??'Review the updated records below before continuing. A previous change may already be saved.'}</Text>
          {existingGarmentDay&&<Text style={shared.body}>A wear date for this piece is already in your history. It may belong to a recorded outfit; your independent save has not been confirmed. After reviewing it, you can deliberately save the draft again.</Text>}
          {draft.kind==='move'&&latestOriginal&&<Text style={shared.body}>The outfit is currently recorded for {latestOriginal.worn_on}. Your chosen date is {draft.input.wornOn}.</Text>}
          {draft.kind==='move'&&!latestOriginal&&!disabled&&<Text accessibilityRole="alert" style={styles.error}>This outfit record is no longer available. You can close the retained draft.</Text>}
          {completed?<NativeButton label="Close draft and keep saved record" disabled={disabled} onPress={closeSaved}/>:
            <NativeButton secondary label={draft.kind==='move'?'Continue with this latest record':'Return to draft'} disabled={disabled||(draft.kind==='move'&&!latestOriginal)} onPress={resumeDraft}/>}
          <NativeButton secondary label="Open draft" disabled={resource.busy} onPress={()=>patchDraft({open:true})}/>
          {draft.problem==='plannerLinked'&&<NativeButton secondary label="Open Weekly Planner" disabled={resource.busy} onPress={()=>router.navigate('/(tabs)/planner')}/>}
        </View>}
        <View style={shared.card}>
          <Text accessibilityRole="header" style={shared.cardTitle}>Build your personal record.</Text>
          <Text style={shared.body}>Record an outfit or one garment you wore. The same history is available on the website and contributes to your wardrobe insights.</Text>
          <NativeButton label="Record an outfit" disabled={actionsDisabled||!snapshot?.wardrobe.length} onPress={()=>start('outfit')}/>
          <NativeButton secondary label="Record one garment" disabled={actionsDisabled||!snapshot?.wardrobe.length} onPress={()=>start('garment')}/>
          {snapshot&&!snapshot.wardrobe.length&&<Text style={shared.body}>Add clothes to your wardrobe to create new records. Existing history stays available below.</Text>}
        </View>
        {snapshot&&<NativeWearRecords key={reviewKey} kind={kind} onKind={chooseKind} outfits={snapshot.outfits} garments={snapshot.garments}
          wardrobe={snapshot.wardrobe} photos={snapshot.photos} disabled={actionsDisabled} onMove={move}
          onRemoveOutfit={entry=>requestRemoval({kind:'outfit',entry,revision:snapshot.revision})}
          onRemoveGarment={entry=>requestRemoval({kind:'garment',entry,revision:snapshot.revision})}/>}
        {snapshot&&kind==='garment'&&snapshot.garments.length>0&&<View style={shared.card}>
          <Text accessibilityRole="header" style={shared.cardTitle}>Start garment counts again</Text>
          <Text style={shared.body}>Reset every garment wear record. Outfit history and Weekly Planner worn markers stay in place.</Text>
          <NativeButton secondary label="Reset garment wear records…" disabled={actionsDisabled} onPress={()=>requestRemoval({kind:'reset',revision:snapshot.revision,count:snapshot.garments.length})}/>
        </View>}
        <NativeButton secondary label="Open wardrobe insights" disabled={resource.busy||Boolean(draft)||Boolean(confirmation)} onPress={()=>router.navigate('/(tabs)/insights')}/>
        <NativeButton secondary label="Manage availability and repeats" disabled={resource.busy||Boolean(draft)||Boolean(confirmation)} onPress={()=>router.navigate('/(tabs)/outfit-rotation')}/>
        <NativeButton secondary label="Open wardrobe" disabled={resource.busy||Boolean(draft)||Boolean(confirmation)} onPress={()=>router.navigate('/(tabs)/wardrobe')}/>
        <Text style={shared.body}>Pull down to refresh changes made on another device. Change a garment date by removing its old record and separately recording the correct date. Planner-linked outfits must first be undone in Weekly Planner.</Text>
      </Screen>
    </KeyboardAvoidingView>
    {draft&&<NativeWearEditor key={draft.key} draft={draft} wardrobe={snapshot?.wardrobe??[]} photos={snapshot?.photos??{}}
      busy={resource.busy} loading={resource.loading} error={resource.error} changed={draftChanged} completed={completed} notice={notice||resource.notice}
      onPatch={value=>{setNotice('');setDraft(previous=>previous?.key===draft.key?{...previous,input:{...previous.input,...value}}:previous);}}
      onSave={()=>void save()} onCancel={()=>{if(!resource.busy)setDraft(null);}} onReload={()=>void resource.reload()} onReviewSaved={reviewSaved} onCloseSaved={closeSaved}/>}
    <Modal visible={Boolean(confirmation)} transparent animationType="none" onRequestClose={()=>{if(!resource.busy)setConfirmation(null);}}>
      <View style={styles.overlay}><ScrollView style={styles.dialog} contentContainerStyle={shared.card} bounces={false} keyboardShouldPersistTaps="handled" accessibilityViewIsModal>
        <Text accessibilityRole="header" style={shared.cardTitle}>{confirmation?.kind==='reset'?'Reset all garment wear records?':'Remove this wear record?'}</Text>
        {confirmName&&<Text style={shared.cardTitle}>{confirmName}</Text>}
        {confirmation?.kind==='garment'&&!snapshot?.wardrobe.some(garment=>garment.item.id===confirmation.entry.item_id)&&<Text selectable style={shared.body}>Item ID: {confirmation.entry.item_id}</Text>}
        {confirmation&&confirmation.kind!=='reset'&&<Text style={shared.body}>{confirmation.entry.worn_on}</Text>}
        <Text style={shared.body}>{confirmation?.kind==='reset'
          ?'This removes all '+confirmation.count+' garment wear records, resetting garment wear counts and cost-per-wear statistics. Outfit history and Weekly Planner worn markers will remain. This cannot be undone here.'
          :confirmation?.kind==='garment'?'This removes this piece’s wear record for the date shown, including links from recorded outfits. The outfit records and Weekly Planner worn markers themselves will remain.'
          :'This removes the outfit record and its linked garment dates where no other record supports them. Independently logged, shared or older garment dates may remain.'}</Text>
        {(confirmChanged||resource.error)&&<Text accessibilityRole="alert" style={styles.error}>Your history changed or could not be verified. Close this message and review the refreshed records before continuing.</Text>}
        <NativeButton label={resource.busy?'Saving…':confirmation?.kind==='reset'?'Reset garment wear records':'Remove wear record'} disabled={disabled||confirmChanged} onPress={()=>void confirm()}/>
        <NativeButton secondary label="Cancel" disabled={resource.busy} onPress={()=>setConfirmation(null)}/>
      </ScrollView></View>
    </Modal>
  </>;
}
const styles=StyleSheet.create({
  flex:{flex:1},error:{fontSize:14,lineHeight:21,color:'#9B3C32'},notice:{fontSize:14,lineHeight:21,color:'#243247'},
  overlay:{flex:1,justifyContent:'center',paddingHorizontal:20,paddingVertical:40,backgroundColor:'rgba(36,50,71,0.35)'},
  dialog:{flexGrow:0,maxHeight:'100%',width:'100%',maxWidth:620,alignSelf:'center',borderRadius:10},
});
