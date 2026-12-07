import {useMemo,useState} from 'react';
import {ActivityIndicator,Keyboard,KeyboardAvoidingView,Modal,Platform,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import type {GarmentStatus} from '@swatchwell/outfit-engine';
import type {NativeRepeatDays,NativeRotationSnapshot} from '../lib/native-rotation-model';
import {ChoiceGroup,NativeButton} from './NativeControls';
import GarmentPhoto from './GarmentPhoto';
import Screen,{styles as shared} from './Screen';

const PAGE_SIZE=24;
const STATUS_OPTIONS:readonly {value:GarmentStatus;label:string}[]=[
  {value:'available',label:'Available'},
  {value:'laundry',label:'In the laundry'},
  {value:'unavailable',label:'Unavailable'},
  {value:'repair',label:'Being repaired'},
];
const STATUS_LABELS:Record<GarmentStatus,string>={
  available:'Available',laundry:'In the laundry',unavailable:'Unavailable',repair:'Being repaired',
};
type RepeatChoice='0'|'7'|'14'|'30';
const REPEAT_OPTIONS:readonly {value:RepeatChoice;label:string}[]=[
  {value:'0',label:'Off'},{value:'7',label:'7 days'},{value:'14',label:'14 days'},{value:'30',label:'30 days'},
];
function repeatLabel(value:NativeRepeatDays):string{return value===0?'Off':value+' days';}
function isStatus(value:GarmentStatus|NativeRepeatDays):value is GarmentStatus{
  return STATUS_OPTIONS.some(option=>option.value===value);
}
function isRepeatDays(value:GarmentStatus|NativeRepeatDays):value is NativeRepeatDays{
  return value===0||value===7||value===14||value===30;
}

export interface NativeRotationDraft {
  key:number;
  kind:'status'|'repeat';
  itemId?:string;
  name:string;
  value:GarmentStatus|NativeRepeatDays;
  initialValue:GarmentStatus|NativeRepeatDays;
  open:boolean;
  reviewRequired:boolean;
}
export interface NativeRotationControlsProps {
  snapshot:NativeRotationSnapshot;
  disabled:boolean;
  loading:boolean;
  busy:boolean;
  error:boolean;
  draft:NativeRotationDraft|null;
  issue:'changed'|'uncertain'|null;
  completed?:boolean;
  onEditStatus:(itemId:string)=>void;
  onEditRepeat:()=>void;
  onStatusChange:(value:GarmentStatus)=>void;
  onRepeatChange:(value:NativeRepeatDays)=>void;
  onSave:()=>void;
  onCancel:()=>void;
  onReload:()=>void;
  onReview:()=>void;
}

/** Local state affects browsing only. The account-scoped parent owns the
 * choice, its captured baseline and every save/recovery transition. */
export default function NativeRotationControls(props:NativeRotationControlsProps){
  const {snapshot,disabled,loading,error,draft}=props;
  const [search,setSearch]=useState('');
  const [shown,setShown]=useState(PAGE_SIZE);
  const statuses=useMemo(()=>new Map(snapshot.statuses.map(row=>[row.itemId,row.status])),[snapshot.statuses]);
  const query=search.trim().toLowerCase();
  const matching=useMemo(()=>snapshot.wardrobe.filter(garment=>!query||[
    garment.item.name,garment.categoryLabel,garment.brand,STATUS_LABELS[statuses.get(garment.item.id)??'available'],
  ].join(' ').toLowerCase().includes(query)),[snapshot.wardrobe,statuses,query]);
  const editDisabled=disabled||Boolean(draft);
  const savedLabel=loading||error?'Last loaded':'Current';
  function changeSearch(value:string){setSearch(value);setShown(PAGE_SIZE);}

  return <>
    <View style={shared.card}>
      <Text accessibilityRole="header" style={shared.cardTitle}>Make room for variety</Text>
      <Text style={shared.body}>Avoid repeating a complete outfit for your chosen number of days, based on recorded wear. Individual pieces can still appear in different combinations.</Text>
      <View style={styles.current}>
        <Text style={styles.label}>{savedLabel} rotation preference</Text>
        <Text style={styles.value}>{repeatLabel(snapshot.repeatDays)}</Text>
      </View>
      {snapshot.repeatDays===0&&<Text style={styles.detail}>Recent outfit records do not exclude repeated combinations while this preference is off.</Text>}
      <NativeButton secondary label="Change rotation preference" disabled={editDisabled} onPress={props.onEditRepeat}
        accessibilityLabel={'Change rotation preference, current value '+repeatLabel(snapshot.repeatDays)}/>
    </View>
    <View style={shared.card}>
      <Text accessibilityRole="header" style={shared.cardTitle}>Garment availability</Text>
      <Text style={shared.body}>Mark pieces that are in the laundry, being repaired or otherwise unavailable for outfit suggestions.</Text>
      {loading&&<View style={styles.activity}><ActivityIndicator color="#243247"/><Text accessibilityLiveRegion="polite" style={styles.detail}>Refreshing saved values…</Text></View>}
      <Text style={styles.label}>Find a piece</Text>
      <TextInput accessibilityLabel="Search garment availability by name, category, brand or status" value={search} onChangeText={changeSearch}
        placeholder="Name, category, brand or status" placeholderTextColor="#756B5C" maxLength={200} autoCapitalize="none" autoCorrect={false}
        returnKeyType="search" style={styles.input}/>
      {search.length>0&&<NativeButton secondary label="Clear search" onPress={()=>changeSearch('')}/>}
      <Text accessibilityLiveRegion="polite" style={styles.detail}>{matching.length} {matching.length===1?'piece':'pieces'}{query?' found':' in your wardrobe'}</Text>
    </View>
    {matching.length===0?<View style={shared.card}>
      <Text style={shared.body}>{snapshot.wardrobe.length?'No pieces match this search. Try another name, category, brand or status.':'Add pieces to your wardrobe to manage their availability here.'}</Text>
    </View>:matching.slice(0,shown).map(garment=>{
      const status=statuses.get(garment.item.id)??'available';
      return <View style={shared.card} key={garment.item.id}>
        <View style={styles.garment}>
          <GarmentPhoto url={snapshot.photos[garment.item.id]} color={garment.item.color} label={garment.categoryLabel}/>
          <View style={styles.garmentCopy}>
            <Text accessibilityRole="header" style={styles.name}>{garment.item.name}</Text>
            <Text style={styles.detail}>{garment.categoryLabel}{garment.brand?' · '+garment.brand:''}</Text>
            <Text style={styles.label}>{savedLabel} availability</Text>
            <View style={[styles.chip,status==='available'&&styles.available]}>
              <Text style={styles.chipText}>{STATUS_LABELS[status]}</Text>
            </View>
          </View>
        </View>
        <NativeButton secondary label="Change availability" disabled={editDisabled} onPress={()=>props.onEditStatus(garment.item.id)}
          accessibilityLabel={'Change availability for '+garment.item.name+', current status '+STATUS_LABELS[status]}/>
      </View>;
    })}
    {matching.length>0&&<View style={styles.footer}>
      <Text style={styles.detail}>Showing {Math.min(shown,matching.length)} of {matching.length} pieces.</Text>
      {shown<matching.length&&<NativeButton secondary label={'Show '+Math.min(PAGE_SIZE,matching.length-shown)+' more pieces'} onPress={()=>setShown(value=>value+PAGE_SIZE)}/>}
    </View>}
    {draft&&<RotationEditor key={draft.key} {...props} draft={draft}/>}
  </>;
}

function RotationEditor(props:NativeRotationControlsProps&{draft:NativeRotationDraft}){
  const {snapshot,draft,disabled,loading,busy,error,issue,completed=false}=props;
  const [discarding,setDiscarding]=useState(false);
  const statusDraft=draft.kind==='status';
  const garment=statusDraft?snapshot.wardrobe.find(value=>value.item.id===draft.itemId):undefined;
  const missing=statusDraft&&!garment;
  const currentStatus=snapshot.statuses.find(row=>row.itemId===draft.itemId)?.status??'available';
  const currentLabel=statusDraft?STATUS_LABELS[currentStatus]:repeatLabel(snapshot.repeatDays);
  const choiceLabel=statusDraft?(isStatus(draft.value)?STATUS_LABELS[draft.value]:'Choose an availability'):
    isRepeatDays(draft.value)?repeatLabel(draft.value):'Choose a rotation preference';
  const valid=statusDraft?isStatus(draft.value):isRepeatDays(draft.value);
  const dirty=draft.value!==draft.initialValue;
  const reviewRequired=draft.reviewRequired||issue!==null;
  const controlsDisabled=disabled||loading||busy||error||reviewRequired||completed||missing;
  const saveDisabled=controlsDisabled||!valid||!dirty;
  function close(){
    if(busy)return;
    if(discarding){setDiscarding(false);return;}
    if(!completed&&(dirty||reviewRequired))setDiscarding(true);
    else props.onCancel();
  }

  return <Modal visible={draft.open} animationType="none" onRequestClose={close} onShow={()=>Keyboard.dismiss()}>
    <SafeAreaView style={styles.modal} accessibilityViewIsModal>
      <View style={styles.topbar}><Text style={styles.brand}>SWATCHWELL</Text><NativeButton secondary label={discarding?'Back':'Close'} disabled={busy} onPress={close}/></View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':'height'}>
        <Screen eyebrow="Outfit rotation" title={statusDraft?'Ready to wear?':'Give your outfits space.'}
          subtitle={statusDraft?draft.name:'Choose when a complete recorded outfit may return to your suggestions.'}
          refreshing={loading} onRefresh={busy?undefined:props.onReload}>
          {discarding?<View style={shared.card}>
            <Text accessibilityRole="header" style={shared.cardTitle}>Discard this choice?</Text>
            <Text style={shared.body}>{reviewRequired?'Your local choice will be closed. If the earlier save succeeded, its value will remain in your account.':'Your unsaved choice will be cleared.'}</Text>
            <NativeButton label="Keep editing" onPress={()=>setDiscarding(false)}/>
            <NativeButton secondary label="Discard choice" onPress={props.onCancel}/>
          </View>:<>
            {error&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>Your latest saved values could not be loaded. Your choice is kept here. Reload before saving.</Text>
              <NativeButton secondary label="Reload saved values" disabled={busy||loading} onPress={props.onReload}/>
            </View>}
            {(busy||loading)&&<View style={styles.activity}><ActivityIndicator color="#243247"/><Text accessibilityLiveRegion="polite" style={[shared.body,styles.activityCopy]}>{busy?'Saving your choice and checking the saved value…':'Refreshing saved values…'}</Text></View>}
            {missing&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>This piece is no longer in your current wardrobe. Its availability cannot be changed here.</Text>
              {draft.itemId&&<Text selectable style={styles.detail}>Item ID: {draft.itemId}</Text>}
            </View>}
            <View style={shared.card}>
              {garment&&<View style={styles.garment}>
                <GarmentPhoto url={snapshot.photos[garment.item.id]} color={garment.item.color} label={garment.categoryLabel}/>
                <View style={styles.garmentCopy}><Text accessibilityRole="header" style={styles.name}>{garment.item.name}</Text><Text style={styles.detail}>{garment.categoryLabel}</Text></View>
              </View>}
              <Text style={styles.label}>{loading||error?'Last loaded value':'Saved value'}</Text>
              <Text style={styles.value}>{currentLabel}</Text>
              <Text style={styles.label}>Your choice</Text>
              <Text style={styles.value}>{choiceLabel}</Text>
            </View>
            {completed&&<View style={shared.card}>
              <Text accessibilityRole="header" style={shared.cardTitle}>Your choice is already in place.</Text>
              <Text style={shared.body}>The current saved value matches your choice. You can close this draft.</Text>
              <NativeButton label="Close and keep saved value" disabled={disabled||busy||loading||error} onPress={props.onCancel}/>
            </View>}
            <View style={shared.card}>
              {statusDraft?<ChoiceGroup<GarmentStatus> label="Choose availability" options={STATUS_OPTIONS} value={draft.value as GarmentStatus}
                disabled={controlsDisabled} onChange={value=>{if(!controlsDisabled)props.onStatusChange(value);}}/>:
                <ChoiceGroup<RepeatChoice> label="Avoid repeating complete outfits for" options={REPEAT_OPTIONS} value={String(draft.value) as RepeatChoice}
                  disabled={controlsDisabled} onChange={value=>{if(!controlsDisabled)props.onRepeatChange(Number(value) as NativeRepeatDays);}}/>}
              <Text style={shared.body}>{statusDraft
                ?'Available pieces can be used in outfit suggestions. Change this value again when a piece is ready to wear.'
                :'This applies to a whole combination of pieces. It uses the dates in your wear history.'}</Text>
            </View>
            {reviewRequired&&!busy&&!completed&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>{issue==='changed'
                ?'The saved value changed. Review the refreshed value before continuing with your choice.'
                :'The save could not be confirmed. Your choice is kept here, and a change may already be saved. Review the latest value before trying again.'}</Text>
              <NativeButton secondary label="Review saved values" disabled={loading||error} onPress={props.onReview}/>
            </View>}
            {!dirty&&!reviewRequired&&!completed&&<Text style={styles.detail}>Choose a different value to save a change.</Text>}
            <NativeButton label={busy?'Saving…':loading?'Refreshing your account…':statusDraft?'Save availability':'Save rotation preference'} disabled={saveDisabled} onPress={props.onSave}
              accessibilityLabel={statusDraft?'Save availability for '+draft.name+' as '+choiceLabel:'Save rotation preference as '+choiceLabel}/>
            <NativeButton secondary label="Cancel" disabled={busy} onPress={close}/>
          </>}
        </Screen>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

const styles=StyleSheet.create({
  modal:{flex:1,backgroundColor:'#F7F6F1'},flex:{flex:1},
  topbar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,paddingHorizontal:20,paddingVertical:8},
  brand:{fontSize:11,fontWeight:'600',letterSpacing:2,color:'#756B5C'},
  label:{fontSize:12,lineHeight:18,fontWeight:'600',color:'#756B5C'},
  value:{fontSize:20,lineHeight:27,fontWeight:'500',color:'#243247'},
  current:{gap:5,paddingVertical:5},
  input:{minHeight:48,paddingHorizontal:12,paddingVertical:12,borderWidth:1,borderColor:'#DED9CE',borderRadius:6,backgroundColor:'#FFFEFA',color:'#243247',fontSize:16},
  activity:{flexDirection:'row',alignItems:'center',gap:12},
  activityCopy:{flex:1,minWidth:0},
  detail:{fontSize:12,lineHeight:18,color:'#696B64',flexShrink:1},
  garment:{flexDirection:'row',alignItems:'center',gap:12},
  garmentCopy:{flex:1,minWidth:0,gap:5},
  name:{fontSize:16,lineHeight:23,fontWeight:'500',color:'#243247',flexShrink:1},
  chip:{alignSelf:'flex-start',maxWidth:'100%',paddingHorizontal:9,paddingVertical:5,borderRadius:6,backgroundColor:'#F0EADF'},
  available:{backgroundColor:'#E7EDE5'},
  chipText:{fontSize:12,lineHeight:18,fontWeight:'500',color:'#243247'},
  footer:{gap:10},
  error:{fontSize:14,lineHeight:21,color:'#9B3C32'},
});
