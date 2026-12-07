import {useCallback,useRef,useState,type Dispatch,type SetStateAction} from 'react';
import {ActivityIndicator,KeyboardAvoidingView,Modal,Platform,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {useRouter} from 'expo-router';
import {addPackingGarment,createTravelPlan,getTravelMissingCategories,refreshTravelDay,regenerateTravelPlan,removePackingGarment,validateTrip,type TravelPlan,type TripInput} from '@swatchwell/outfit-engine';
import NativePremiumGate from '../../components/NativePremiumGate';
import NativeTripEditor,{INITIAL_TRIP} from '../../components/NativeTripEditor';
import NativeTravelPlan from '../../components/NativeTravelPlan';
import {NativeButton} from '../../components/NativeControls';
import Screen,{styles as shared} from '../../components/Screen';
import {loadNativeTravel,saveNativeTravel,deleteNativeTravel,type NativeTravelSnapshot} from '../../lib/native-travel-store';
import {sameNativeTravelEntry,type NativeTravelEntry} from '../../lib/native-travel-model';
import {secureNativeId} from '../../lib/native-uuid';
import {useNativePremiumResource} from '../../lib/use-native-premium-resource';
import {useNativeAccount} from '../../lib/native-account';

const subtitle='A compact travel wardrobe, built around the pieces you already own.';
const tables=['user_travel_plans','user_style_data'];
interface Draft {key:number;initial:TripInput;input:TripInput;creationId:string|null;open:boolean;reviewRequired:boolean}
type Confirmation={entry:NativeTravelEntry;kind:'trip'|'garment'|'essential'|'regenerate';itemId?:string;itemName?:string};
type BuildChange=(plan:TravelPlan,snapshot:NativeTravelSnapshot)=>TravelPlan|null;

export default function TravelScreen(){
  const {account,plan,isCurrentAccount}=useNativeAccount();
  const owner=account&&isCurrentAccount(account.id)&&plan?.premium!==false?account.id:null;
  return <TravelFeature key={owner??'no-account'} owner={owner}/>;
}
function TravelFeature({owner}:{owner:string|null}){
  const {isCurrentAccount}=useNativeAccount();
  const [draft,setDraft]=useState<Draft|null>(null);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const sequence=useRef(0);
  const updateDraft:Dispatch<SetStateAction<Draft|null>>=value=>{if(owner&&isCurrentAccount(owner))setDraft(value);};
  const select=(id:string|null)=>{if(owner&&isCurrentAccount(owner))setSelectedId(id);};
  return <NativePremiumGate feature="Travel capsule" description={subtitle}>{accountId=>
    <TravelContent key={accountId} accountId={accountId} draft={owner===accountId?draft:null} setDraft={updateDraft}
      selectedId={owner===accountId?selectedId:null} select={select} nextDraftKey={()=>++sequence.current}/>
  }</NativePremiumGate>;
}

function TravelContent({accountId,draft,setDraft,selectedId,select,nextDraftKey}:{accountId:string;draft:Draft|null;setDraft:Dispatch<SetStateAction<Draft|null>>;selectedId:string|null;select:(id:string|null)=>void;nextDraftKey:()=>number}){
  const router=useRouter();
  const loader=useCallback((current:()=>boolean)=>loadNativeTravel(accountId,current),[accountId]);
  const resource=useNativePremiumResource(accountId,'travel',loader,tables);
  const [confirmation,setConfirmation]=useState<Confirmation|null>(null);
  const [notice,setNotice]=useState('');
  const [search,setSearch]=useState('');
  const [shown,setShown]=useState(12);
  const plans=resource.data?.plans??[];
  const active=selectedId?plans.find(entry=>entry.id===selectedId):undefined;
  const existing=draft?.creationId?plans.find(entry=>entry.id===draft.creationId)??null:null;
  const disabled=!resource.data||resource.loading||resource.busy||resource.error;
  const actionsDisabled=disabled||Boolean(draft)||Boolean(confirmation);
  const confirmChanged=Boolean(confirmation&&!sameNativeTravelEntry(confirmation.entry,plans.find(entry=>entry.id===confirmation.entry.id)));
  const query=search.trim().toLowerCase();
  const matching=plans.filter(entry=>!query||entry.plan.input.destination.toLowerCase().includes(query));

  function patchDraft(value:Partial<Draft>){setDraft(previous=>previous?.key===draft?.key&&previous?{...previous,...value}:previous);}
  function start(){
    if(actionsDisabled)return;
    const initial={...INITIAL_TRIP,activities:[...INITIAL_TRIP.activities]};
    setNotice('');setDraft({key:nextDraftKey(),initial,input:initial,creationId:null,open:true,reviewRequired:false});
  }
  async function create(){
    if(disabled||!draft||draft.reviewRequired||existing||validateTrip(draft.input)||!resource.data?.wardrobe.length)return;
    let id=draft.creationId;
    try{id??=secureNativeId();}
    catch{setNotice('Secure trip creation is unavailable in this device build. Your draft is kept here.');return;}
    const creationId=id,input={...draft.input,destination:draft.input.destination.trim(),activities:[...draft.input.activities]};
    setNotice('');
    await resource.mutate(async(snapshot,current)=>{
      if(snapshot.plans.some(entry=>entry.id===creationId))throw new Error('Trip already exists.');
      const plan=createTravelPlan(input,snapshot.wardrobe.map(garment=>garment.item),snapshot.season,()=>creationId);
      // Retain this primary key before sending. A deliberate retry after
      // reviewing the list remains an insert with the same ID, never upsert.
      patchDraft({creationId,reviewRequired:true});
      await saveNativeTravel(accountId,plan,null,current);
      if(current()){select(plan.id);setDraft(null);}
      return 'Your trip and packing list are saved.';
    });
  }
  async function change(target:NativeTravelEntry,build:BuildChange,message:string):Promise<boolean>{
    if(disabled)return false;
    setNotice('');
    return resource.mutate(async(snapshot,current)=>{
      const latest=snapshot.plans.find(entry=>entry.id===target.id);
      if(!latest||!sameNativeTravelEntry(target,latest))throw new Error('Trip changed.');
      const next=build(latest.plan,snapshot);
      if(!next)return 'No alternative outfit is available. The saved plan was kept.';
      await saveNativeTravel(accountId,next,latest,current);
      return message;
    });
  }
  async function addEssential(name:string):Promise<boolean>{
    if(actionsDisabled||!active||!name.trim())return false;
    const normalized=name.trim();
    if(active.plan.essentials.some(item=>item.name.trim().toLowerCase()===normalized.toLowerCase())){
      setNotice('An essential with this name is already in your list.');return false;
    }
    let id:string;
    try{id=secureNativeId();}
    catch{setNotice('Secure item creation is unavailable in this device build.');return false;}
    return change(active,plan=>{
      if(plan.essentials.some(item=>item.name.trim().toLowerCase()===normalized.toLowerCase()))throw new Error('Essential already exists.');
      return {...plan,essentials:[...plan.essentials,{id,name:normalized,packed:false}]};
    },'Essential added to your packing list.');
  }
  async function confirm(){
    if(disabled||!confirmation||confirmChanged)return;
    const target=confirmation;
    if(target.kind==='trip'){
      await resource.mutate(async(snapshot,current)=>{
        try{
          const latest=snapshot.plans.find(entry=>entry.id===target.entry.id);
          if(!latest||!sameNativeTravelEntry(target.entry,latest))throw new Error('Trip changed.');
          await deleteNativeTravel(accountId,latest,current);
          if(current())select(null);
          return 'Travel plan deleted.';
        }finally{if(current())setConfirmation(null);}
      });
    }else{
      await change(target.entry,(plan,snapshot)=>target.kind==='regenerate'
        ?regenerateTravelPlan(plan,snapshot.wardrobe.map(garment=>garment.item),snapshot.season)
        :target.kind==='garment'?removePackingGarment(plan,target.itemId!)
        :{...plan,essentials:plan.essentials.filter(item=>item.id!==target.itemId)},
      target.kind==='regenerate'?'Daily outfits regenerated.':'Item removed from this trip.');
      setConfirmation(previous=>previous===target?null:previous);
    }
  }
  function choose(id:string|null){if(!resource.busy){setNotice('');select(id);}}
  const confirmTitle=confirmation?.kind==='trip'?'Delete this travel plan?':confirmation?.kind==='regenerate'?'Regenerate all daily outfits?':confirmation?.kind==='garment'?'Remove this piece from the trip?':'Remove this essential?';
  const confirmDescription=confirmation?.kind==='trip'?'The saved itinerary and packing checklist will be removed.':confirmation?.kind==='regenerate'
    ?'Rebuild the outfits from your current wardrobe. Pieces no longer used may leave the packing list. Manually added extras and essentials are kept.'
    :confirmation?.kind==='garment'?'This removes the piece from every day and from the packing list for this trip.':'This removes the essential from this trip’s packing checklist.';

  return <>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':'height'}>
    <Screen eyebrow="Swatchwell Premium" title="Travel, thoughtfully packed." subtitle={subtitle}
      refreshing={resource.loading} onRefresh={resource.busy?undefined:()=>void resource.reload()}>
      {selectedId&&<NativeButton secondary label="Back to saved trips" disabled={resource.busy||Boolean(draft)||Boolean(confirmation)} onPress={()=>choose(null)}/>}
      {resource.error&&<View style={shared.card}>
        <Text accessibilityRole="alert" style={styles.error}>Your latest trips and wardrobe could not be loaded. Editing is paused until a successful refresh.</Text>
        <NativeButton secondary label="Reload trips and wardrobe" disabled={resource.busy||resource.loading} onPress={()=>void resource.reload()}/>
      </View>}
      {(notice||resource.notice)&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice||resource.notice}</Text>}
      {resource.loading&&!resource.data&&<View style={shared.card}><ActivityIndicator color="#243247"/><Text style={shared.body}>Loading your trips and wardrobe…</Text></View>}
      {draft&&!draft.open&&<View style={shared.card}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Your trip draft is kept here.</Text>
        <Text style={shared.body}>Review the saved trips. The previous save may already have succeeded.</Text>
        {existing&&<NativeButton label={'Open saved trip: '+existing.plan.input.destination} disabled={disabled} onPress={()=>{choose(existing.id);setDraft(null);}}/>}
        <NativeButton secondary label="Return to draft" disabled={disabled} onPress={()=>{setNotice('');patchDraft({open:true,reviewRequired:false});}}/>
      </View>}
      {!selectedId?<>
        <View style={shared.card}>
          <Text accessibilityRole="header" style={shared.cardTitle}>Your next trip starts here.</Text>
          <Text style={shared.body}>Plan up to 31 days, explore outfits and check off what you pack. Your saved trips are shared with the website.</Text>
          <NativeButton label="Create a travel capsule" disabled={actionsDisabled} onPress={start}/>
        </View>
        {plans.length>0&&<View style={shared.card}>
          <Text accessibilityRole="header" style={shared.cardTitle}>Saved trips · {plans.length}</Text>
          <TextInput accessibilityLabel="Search saved destinations" value={search} onChangeText={value=>{setSearch(value);setShown(12);}}
            placeholder="Search destinations" placeholderTextColor="#756B5C" style={styles.input}/>
          {!matching.length&&<Text style={shared.body}>No saved destinations match your search.</Text>}
        </View>}
        {matching.slice(0,shown).map(entry=><View key={entry.id} style={shared.card}>
          <Text accessibilityRole="header" style={styles.destination}>{entry.plan.input.destination}</Text>
          <Text style={shared.body}>{entry.plan.input.startDate} – {entry.plan.input.endDate} · {entry.plan.days.length} days</Text>
          <Text style={styles.detail}>{entry.plan.entries.length} wardrobe pieces · {entry.plan.essentials.length} essentials</Text>
          <NativeButton secondary label="Open travel plan" accessibilityLabel={'Open travel plan for '+entry.plan.input.destination} disabled={resource.busy||Boolean(draft)||Boolean(confirmation)} onPress={()=>choose(entry.id)}/>
        </View>)}
        {matching.length>shown&&<NativeButton secondary label={'Show more trips ('+(matching.length-shown)+' remaining)'} onPress={()=>setShown(value=>value+12)}/>}
      </>:active&&resource.data?<NativeTravelPlan key={active.id} entry={active} wardrobe={resource.data.wardrobe} photos={resource.data.photos} disabled={actionsDisabled}
        onToggleGarment={itemId=>{if(!actionsDisabled)void change(active,plan=>({...plan,entries:plan.entries.map(item=>item.itemId===itemId?{...item,packed:!item.packed}:item)}),'Packing checklist saved.');}}
        onRemoveGarment={itemId=>{if(!actionsDisabled)setConfirmation({entry:active,kind:'garment',itemId,itemName:resource.data?.wardrobe.find(garment=>garment.item.id===itemId)?.item.name});}}
        onAddGarment={itemId=>{if(!actionsDisabled)void change(active,(plan,snapshot)=>addPackingGarment(plan,itemId,new Set(snapshot.wardrobe.map(garment=>garment.item.id))),'Extra piece added to your packing list.');}}
        onToggleEssential={id=>{if(!actionsDisabled)void change(active,plan=>({...plan,essentials:plan.essentials.map(item=>item.id===id?{...item,packed:!item.packed}:item)}),'Essential checklist saved.');}}
        onRemoveEssential={itemId=>{if(!actionsDisabled)setConfirmation({entry:active,kind:'essential',itemId,itemName:active.plan.essentials.find(item=>item.id===itemId)?.name});}}
        onAddEssential={addEssential}
        onRefreshDay={index=>{if(!actionsDisabled)void change(active,(plan,snapshot)=>refreshTravelDay(plan,index,snapshot.wardrobe.map(garment=>garment.item),snapshot.season),'Day outfit refreshed.');}}
        onRegenerate={()=>{if(!actionsDisabled)setConfirmation({entry:active,kind:'regenerate'});}}
        onDelete={()=>{if(!actionsDisabled)setConfirmation({entry:active,kind:'trip'});}}/>:
        !resource.loading&&!resource.error&&<View style={shared.card}><Text accessibilityRole="alert" style={shared.body}>This travel plan is no longer available. Return to your saved trips to choose another.</Text></View>}
      <NativeButton secondary label="Open wardrobe" disabled={resource.busy||Boolean(draft)||Boolean(confirmation)} onPress={()=>router.navigate('/(tabs)/wardrobe')}/>
      <Text style={shared.body}>Pull down to refresh changes made on another device. Packing a piece here does not mark it as worn.</Text>
    </Screen>
    </KeyboardAvoidingView>
    {draft&&<NativeTripEditor key={draft.key} visible={draft.open} initial={draft.initial} input={draft.input} existing={existing}
      busy={resource.busy} loading={resource.loading} error={resource.error} reviewRequired={draft.reviewRequired} wardrobeCount={resource.data?.wardrobe.length??0}
      missingCategories={getTravelMissingCategories(resource.data?.wardrobe.map(garment=>garment.item)??[])} notice={notice}
      onPatch={value=>{setNotice('');setDraft(previous=>previous?.key===draft.key?{...previous,input:{...previous.input,...value}}:previous);}}
      onSave={()=>void create()} onCancel={()=>{if(!resource.busy)setDraft(null);}} onReload={()=>void resource.reload()}
      onReviewSaved={()=>{select(null);patchDraft({open:false});}} onOpenSaved={()=>{if(existing&&!disabled){choose(existing.id);setDraft(null);}}}/>}
    <Modal visible={Boolean(confirmation)} transparent animationType="none" onRequestClose={()=>{if(!resource.busy)setConfirmation(null);}}>
      <View style={styles.overlay}><ScrollView style={styles.dialog} contentContainerStyle={shared.card} bounces={false} keyboardShouldPersistTaps="handled" accessibilityViewIsModal>
        <Text accessibilityRole="header" style={shared.cardTitle}>{confirmTitle}</Text>
        <Text style={styles.destination}>{confirmation?.entry.plan.input.destination}</Text>
        {confirmation?.itemName&&<Text style={shared.cardTitle}>{confirmation.itemName}</Text>}
        <Text style={shared.body}>{confirmDescription}</Text>
        {(confirmChanged||resource.error)&&<Text accessibilityRole="alert" style={styles.error}>This trip changed or could not be verified. Close this message and review the refreshed plan before continuing.</Text>}
        <NativeButton label={resource.busy?'Saving…':confirmation?.kind==='trip'?'Delete travel plan':confirmation?.kind==='regenerate'?'Regenerate outfits':'Remove from trip'} disabled={disabled||confirmChanged} onPress={()=>void confirm()}/>
        <NativeButton secondary label="Cancel" disabled={resource.busy} onPress={()=>setConfirmation(null)}/>
      </ScrollView></View>
    </Modal>
  </>;
}

const styles=StyleSheet.create({
  flex:{flex:1},
  destination:{fontSize:20,lineHeight:28,fontWeight:'600',color:'#243247'},
  detail:{fontSize:12,lineHeight:18,color:'#756B5C'},notice:{fontSize:14,lineHeight:21,color:'#55745D'},error:{fontSize:14,lineHeight:21,color:'#9B3C32'},
  input:{minHeight:48,borderWidth:1,borderColor:'#DED9CE',borderRadius:6,paddingHorizontal:12,paddingVertical:12,color:'#243247',backgroundColor:'#FFFEFA',fontSize:16},
  overlay:{flex:1,justifyContent:'center',padding:24,backgroundColor:'rgba(19,29,39,.45)'},dialog:{width:'100%',maxWidth:480,maxHeight:'90%',flexGrow:0,alignSelf:'center'},
});
