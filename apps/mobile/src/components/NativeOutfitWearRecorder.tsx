import {useCallback,useEffect,useRef,useState,type Dispatch,type SetStateAction} from 'react';
import {ActivityIndicator,Keyboard,KeyboardAvoidingView,Modal,Platform,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import NativePremiumGate from './NativePremiumGate';
import NativeWearRecords from './NativeWearRecords';
import GarmentPhoto from './GarmentPhoto';
import {NativeButton} from './NativeControls';
import Screen,{styles as shared} from './Screen';
import {useNativeAccount} from '../lib/native-account';
import {useNativePremiumResource} from '../lib/use-native-premium-resource';
import {loadNativeWear,mutateNativeWear} from '../lib/native-wear-store';
import {isNativeWearDate,localNativeWearDate,validateNativeWearInput,type NativeWearDraft,type NativeWearInput} from '../lib/native-wear-model';
import {secureNativeId} from '../lib/native-uuid';

const tables=['user_style_data','user_garment_wear_events','user_outfit_wear_events'];
type Stage='edit'|'review';
export interface NativeOutfitWearRecorderProps {accountId:string;input:NativeWearInput;onClose:()=>void;onRecorded:()=>void}
function copy(input:NativeWearInput):NativeWearInput{return {...input,itemIds:[...input.itemIds]};}

export default function NativeOutfitWearRecorder(props:NativeOutfitWearRecorderProps){
  return <RecorderSession key={props.accountId} {...props}/>;
}
function RecorderSession({accountId,input,onClose,onRecorded}:NativeOutfitWearRecorderProps){
  const {isCurrentAccount}=useNativeAccount();
  const [draft,setDraft]=useState<NativeWearDraft>(()=>({key:1,kind:'outfit',input:copy(input),initial:copy(input),original:null,revision:0,entryId:null,submitted:null,open:true,reviewRequired:false,problem:null}));
  const [stage,setStage]=useState<Stage>('edit');
  const [discarding,setDiscarding]=useState(false);
  const [busy,setBusyState]=useState(false);
  const busyRef=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;busyRef.current=false;};},[]);
  const current=useCallback(()=>mounted.current&&isCurrentAccount(accountId),[accountId,isCurrentAccount]);
  const setBusy=useCallback((value:boolean)=>{busyRef.current=value;if(current())setBusyState(value);},[current]);
  const update:Dispatch<SetStateAction<NativeWearDraft>>=value=>{if(current())setDraft(value);};
  function close(){
    if(!current()||busyRef.current)return;
    if(discarding){setDiscarding(false);return;}
    if(draft.submitted||draft.entryId||JSON.stringify(draft.input)!==JSON.stringify(draft.initial))setDiscarding(true);
    else onClose();
  }
  return <Modal visible animationType="none" onRequestClose={close} onShow={()=>Keyboard.dismiss()}>
    <SafeAreaView style={styles.root} accessibilityViewIsModal>
      <View style={styles.topbar}><Text style={styles.brand}>SWATCHWELL</Text><NativeButton secondary label={discarding?'Back':'Close'} disabled={busy} onPress={close}/></View>
      {discarding?<Screen eyebrow="Wear history" title="Close this outfit draft?">
        <View style={shared.card}><Text style={shared.body}>{draft.submitted||draft.entryId?'The local draft will close. An earlier save may still be in your wear history.':'Your unsaved changes will be cleared.'}</Text>
          <NativeButton label="Keep editing" onPress={()=>{if(current())setDiscarding(false);}}/>
          <NativeButton secondary label="Discard draft and close" onPress={()=>{if(current()&&!busyRef.current)onClose();}}/>
        </View>
      </Screen>:<NativePremiumGate feature="Record an outfit" description="Add a confirmed outfit to your private wear history.">{verifiedId=>
        verifiedId===accountId&&current()?<RecorderContent accountId={accountId} draft={draft} setDraft={update} stage={stage}
          setStage={value=>{if(current())setStage(value);}} setBusy={setBusy} busyRef={busyRef}
          onCloseSaved={()=>{if(current()&&!busyRef.current)onClose();}}
          onRecorded={()=>{if(current())onRecorded();}}/>:null
      }</NativePremiumGate>}
    </SafeAreaView>
  </Modal>;
}

interface ContentProps {
  accountId:string;draft:NativeWearDraft;setDraft:Dispatch<SetStateAction<NativeWearDraft>>;stage:Stage;setStage:(value:Stage)=>void;
  setBusy:(value:boolean)=>void;busyRef:{current:boolean};onCloseSaved:()=>void;onRecorded:()=>void;
}
function RecorderContent({accountId,draft,setDraft,stage,setStage,setBusy,busyRef,onCloseSaved,onRecorded}:ContentProps){
  const loader=useCallback((current:()=>boolean)=>loadNativeWear(accountId,current),[accountId]);
  const resource=useNativePremiumResource(accountId,'outfit-recorder',loader,tables);
  const active=useRef(true);
  const [notice,setNotice]=useState('');
  const [reviewKind,setReviewKind]=useState<'outfit'|'garment'>('outfit');
  useEffect(()=>{setBusy(resource.busy);},[resource.busy,setBusy]);
  useEffect(()=>{active.current=true;return()=>{active.current=false;setBusy(false);};},[setBusy]);
  const snapshot=resource.data;
  const unavailable=!snapshot||resource.loading||resource.busy||resource.error;
  const existing=draft.entryId?snapshot?.outfits.find(entry=>entry.id===draft.entryId):undefined;
  const accepted=snapshot?validateNativeWearInput(draft.input,snapshot.wardrobe):null;
  const byId=new Map(snapshot?.wardrobe.map(garment=>[garment.item.id,garment])??[]);
  const missing=snapshot?draft.input.itemIds.filter(id=>!byId.has(id)):[];
  const editingDisabled=resource.busy||draft.reviewRequired||Boolean(existing);
  function patch(value:Partial<NativeWearInput>){if(!editingDisabled)setDraft(previous=>({...previous,input:{...previous.input,...value}}));}
  function review(){if(unavailable)return;setReviewKind('outfit');setStage('review');}
  function resume(){
    if(unavailable||existing||!snapshot)return;
    setDraft(previous=>({...previous,revision:snapshot.revision,submitted:null,reviewRequired:false,problem:null}));
    setNotice('');setStage('edit');
  }
  async function save(){
    if(unavailable||!snapshot||!accepted||draft.reviewRequired||existing||stage!=='edit'||busyRef.current)return;
    let entryId=draft.entryId;
    try{entryId??=secureNativeId();}catch{setNotice('Secure recording is unavailable in this device build. Your draft is kept here.');return;}
    const submitted=copy(accepted),id=entryId;
    setBusy(true);setNotice('');
    try{
      await resource.mutate(async(currentSnapshot,current)=>{
        setDraft(previous=>({...previous,entryId:id,submitted:copy(submitted),reviewRequired:true,problem:'uncertain',revision:currentSnapshot.revision}));
        const result=await mutateNativeWear(accountId,currentSnapshot,{action:'outfit_add',entryId:id,itemIds:[...submitted.itemIds],name:submitted.name||null,wornOn:submitted.wornOn},current);
        if(current()){
          if(result.status==='applied')onRecorded();
          else setDraft(previous=>({...previous,problem:result.status}));
        }
        return result.status==='applied'?'Outfit wear recorded.':'Your wear history changed. Review the saved records before continuing.';
      });
    }finally{if(active.current)setBusy(false);}
  }
  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':'height'}>
    <Screen eyebrow="Wear history" title={stage==='review'?'Review your saved history.':'Remember this outfit.'}
      subtitle={stage==='review'?'Check the latest records before continuing with your retained draft.':'Confirm the date and the pieces you wore.'}
      refreshing={resource.loading} onRefresh={resource.busy?undefined:()=>void resource.reload()}>
      {resource.error&&<View style={shared.card}><Text accessibilityRole="alert" style={styles.error}>Your latest history and wardrobe could not be loaded. Your draft is kept here; reload before saving.</Text>
        <NativeButton secondary label="Reload history and wardrobe" disabled={resource.busy||resource.loading} onPress={()=>void resource.reload()}/></View>}
      {resource.loading&&!snapshot&&<View style={styles.activity}><ActivityIndicator color="#243247"/><Text style={[shared.body,styles.grow]}>Checking your wardrobe and complete wear history…</Text></View>}
      {(notice||resource.notice)&&<Text accessibilityLiveRegion="polite" style={shared.body}>{notice||resource.notice}</Text>}
      {existing&&<View style={shared.card}><Text accessibilityRole="header" style={shared.cardTitle}>This draft already has a saved record.</Text>
        <Text style={shared.body}>Its saved date is {existing.worn_on}. Review the record below before closing the draft.</Text>
        <NativeButton label="Keep saved record and close" disabled={unavailable} onPress={onCloseSaved}/></View>}
      {existing&&snapshot?<NativeWearRecords kind={reviewKind} onKind={setReviewKind} outfits={[existing]} garments={snapshot.garments} wardrobe={snapshot.wardrobe} photos={snapshot.photos}
        disabled onMove={()=>{}} onRemoveOutfit={()=>{}} onRemoveGarment={()=>{}}/>:stage==='review'?<>
        <View style={shared.card}><Text style={shared.body}>Your chosen date is {draft.input.wornOn}. Returning to the draft keeps the same registration identity and asks you to save explicitly.</Text>
          <NativeButton label="Back to draft after review" disabled={unavailable} onPress={resume}/></View>
        {snapshot&&<NativeWearRecords kind={reviewKind} onKind={setReviewKind} outfits={snapshot.outfits} garments={snapshot.garments} wardrobe={snapshot.wardrobe} photos={snapshot.photos}
          disabled onMove={()=>{}} onRemoveOutfit={()=>{}} onRemoveGarment={()=>{}}/>}
      </>:<>
        <View style={shared.card}>
          <Text style={styles.label}>Worn on · YYYY-MM-DD</Text>
          <TextInput accessibilityLabel="Worn on, year month day" value={draft.input.wornOn} onChangeText={wornOn=>patch({wornOn})} maxLength={10} autoCapitalize="none" autoCorrect={false}
            editable={!editingDisabled} placeholder="YYYY-MM-DD" placeholderTextColor="#756B5C" style={styles.input}/>
          <NativeButton secondary label="Use today" disabled={editingDisabled} onPress={()=>patch({wornOn:localNativeWearDate()})}/>
          {!isNativeWearDate(draft.input.wornOn)&&<Text accessibilityLiveRegion="polite" style={styles.error}>Enter a valid date no later than today.</Text>}
          <Text style={styles.label}>Outfit name · optional</Text>
          <TextInput accessibilityLabel="Outfit name, optional" value={draft.input.name} onChangeText={name=>patch({name})} maxLength={2000} editable={!editingDisabled} style={styles.input}/>
        </View>
        <View style={shared.card}><Text accessibilityRole="header" style={shared.cardTitle}>The pieces you chose</Text>
          {draft.input.itemIds.map((id,index)=>{const garment=byId.get(id);return <View key={id+':'+index} style={styles.garment}>
            {garment&&<GarmentPhoto url={snapshot?.photos[id]} color={garment.item.color} label={garment.categoryLabel}/>}
            <View style={styles.grow}><Text style={styles.name}>{garment?.item.name??(snapshot?'Piece no longer in wardrobe':'Checking this piece…')}</Text>
              {garment?<Text style={styles.detail}>{garment.categoryLabel}</Text>:<Text selectable style={styles.detail}>Item ID: {id}</Text>}</View>
          </View>;})}
          {missing.length>0&&<Text accessibilityRole="alert" style={styles.error}>A selected piece is no longer in your wardrobe. This outfit cannot be recorded. Close this draft and choose a current outfit.</Text>}
        </View>
        {draft.reviewRequired&&!resource.busy&&<View style={shared.card}>
          <Text accessibilityRole="alert" style={styles.error}>{draft.problem==='changed'?'Your history changed. Review its latest records before trying again.':'The save could not be confirmed. A record may already be saved. Review your history before trying again.'}</Text>
          <NativeButton secondary label="Review saved history" disabled={unavailable} onPress={review}/>
        </View>}
        {!accepted&&snapshot&&!missing.length&&!editingDisabled&&<Text style={styles.detail}>Use a valid date and a single line of ordinary text for the optional name.</Text>}
        <NativeButton label={resource.busy?'Saving…':resource.loading?'Checking your account…':'Record outfit as worn'} disabled={unavailable||!accepted||editingDisabled} onPress={()=>void save()}/>
      </>}
    </Screen>
  </KeyboardAvoidingView>;
}

const styles=StyleSheet.create({
  root:{flex:1,backgroundColor:'#F7F6F1'},flex:{flex:1},grow:{flex:1,minWidth:0,gap:5},
  topbar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,paddingHorizontal:20,paddingVertical:8},
  brand:{fontSize:11,fontWeight:'600',letterSpacing:2,color:'#756B5C'},
  label:{fontSize:12,lineHeight:18,fontWeight:'600',color:'#756B5C'},
  input:{minHeight:48,paddingHorizontal:12,paddingVertical:12,borderWidth:1,borderColor:'#DED9CE',borderRadius:6,backgroundColor:'#FFFEFA',color:'#243247',fontSize:16},
  garment:{flexDirection:'row',alignItems:'center',gap:12},name:{fontSize:15,lineHeight:21,fontWeight:'500',color:'#243247'},
  detail:{fontSize:12,lineHeight:18,color:'#696B64'},error:{fontSize:14,lineHeight:21,color:'#9B3C32'},activity:{flexDirection:'row',alignItems:'center',gap:12},
});
