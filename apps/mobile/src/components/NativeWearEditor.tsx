import {useState} from 'react';
import {KeyboardAvoidingView,Modal,Platform,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {isNativeWearDate,localNativeWearDate,validateNativeWearInput,type NativeWearDraft,type NativeWearInput} from '../lib/native-wear-model';
export type {NativeWearDraft} from '../lib/native-wear-model';
import type {NativeGarment} from '../lib/native-style-data';
import GarmentPhoto from './GarmentPhoto';
import {NativeButton} from './NativeControls';
import Screen,{styles as shared} from './Screen';

interface Props {
  draft:NativeWearDraft;wardrobe:NativeGarment[];photos:Record<string,string>;
  busy:boolean;loading:boolean;error:boolean;changed:boolean;completed:string|null;notice:string;
  onPatch:(value:Partial<NativeWearInput>)=>void;onSave:()=>void;onCancel:()=>void;
  onReload:()=>void;onReviewSaved:()=>void;onCloseSaved:()=>void;
}

export default function NativeWearEditor(props:Props){
  const {draft,wardrobe,photos,busy,loading,error,changed,completed,notice}=props;
  const {input,kind}=draft;
  const [discarding,setDiscarding]=useState(false);
  const [search,setSearch]=useState('');
  const [shown,setShown]=useState(12);
  const moving=kind==='move',single=kind==='garment';
  const editingDisabled=busy||draft.reviewRequired||changed||Boolean(completed);
  const valid=moving?isNativeWearDate(input.wornOn)&&input.wornOn!==draft.original?.worn_on:
    Boolean(validateNativeWearInput(input,wardrobe))&&(!single||input.itemIds.length===1);
  const disabled=editingDisabled||loading||error||!valid;
  const dirty=JSON.stringify(input)!==JSON.stringify(draft.initial);
  const query=search.trim().toLowerCase();
  const matching=wardrobe.filter(garment=>!query||[garment.item.name,garment.categoryLabel,garment.brand].some(value=>value.toLowerCase().includes(query)));
  const byId=new Map(wardrobe.map(garment=>[garment.item.id,garment]));
  function patch(value:Partial<NativeWearInput>){if(!editingDisabled)props.onPatch(value);}
  function close(){if(!busy){if(dirty||draft.submitted)setDiscarding(true);else props.onCancel();}}
  function choose(id:string){
    if(editingDisabled)return;
    const selected=input.itemIds.includes(id);
    if(single)patch({itemIds:selected?[]:[id]});
    else if(selected)patch({itemIds:input.itemIds.filter(itemId=>itemId!==id)});
    else if(input.itemIds.length<64)patch({itemIds:[...input.itemIds,id]});
  }
  return <Modal visible={draft.open} animationType="none" onRequestClose={close}>
    <SafeAreaView style={styles.root} accessibilityViewIsModal>
      <View style={styles.topbar}><Text style={styles.brand}>SWATCHWELL</Text><NativeButton secondary label="Close" disabled={busy} onPress={close}/></View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':'height'}>
        <Screen eyebrow="Wear history" title={moving?'Correct an outfit date.':single?'Record a piece you wore.':'Remember what you wore.'}
          subtitle={moving?'Change the date of this recorded outfit.':single?'Add one wear date for a piece in your wardrobe.':'Choose your own pieces and save an outfit to your history.'}
          refreshing={loading} onRefresh={busy?undefined:props.onReload}>
          {discarding?<View style={shared.card}>
            <Text accessibilityRole="header" style={shared.cardTitle}>Discard this draft?</Text>
            <Text style={shared.body}>{draft.submitted?'This closes the local draft. A change already saved to your account will remain in your history.':'Your unsaved choices will be cleared.'}</Text>
            <NativeButton label="Keep editing" onPress={()=>setDiscarding(false)}/>
            <NativeButton secondary label="Discard draft" onPress={props.onCancel}/>
          </View>:<>
            {completed&&<View style={shared.card}>
              <Text accessibilityRole="header" style={shared.cardTitle}>Review the saved record.</Text>
              <Text style={shared.body}>{completed}</Text>
              <NativeButton label="Close draft and view history" disabled={busy||loading||error} onPress={props.onCloseSaved}/>
            </View>}
            {error&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>Your latest history and wardrobe could not be loaded. Your draft is kept here. Reload before saving.</Text>
              <NativeButton secondary label="Reload history and wardrobe" disabled={busy||loading} onPress={props.onReload}/>
            </View>}
            {notice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
            {moving&&<View style={shared.card}>
              <Text accessibilityRole="header" style={shared.cardTitle}>{draft.original?.outfit_name||'Recorded outfit'}</Text>
              <Text style={shared.body}>Previously recorded for {draft.original?.worn_on}</Text>
              {input.itemIds.map((id,index)=><Text key={id+':'+index} style={styles.detail}>{byId.get(id)?.item.name??'Piece no longer in wardrobe · '+id}</Text>)}
              <Text style={shared.body}>This changes the outfit date and its linked garment dates. Garment dates supported by other records may remain.</Text>
            </View>}
            <View style={shared.card}>
              <Text accessibilityRole="header" style={shared.cardTitle}>When did you wear it?</Text>
              <Text style={styles.label}>Worn on · YYYY-MM-DD</Text>
              <TextInput accessibilityLabel="Worn on, year month day" value={input.wornOn} onChangeText={wornOn=>patch({wornOn})} maxLength={10}
                placeholder="YYYY-MM-DD" placeholderTextColor="#756B5C" autoCapitalize="none" autoCorrect={false} editable={!editingDisabled} style={styles.input}/>
              <NativeButton secondary label="Use today" disabled={editingDisabled} onPress={()=>patch({wornOn:localNativeWearDate()})}/>
              <Text style={shared.body}>Use today or an earlier date in your local calendar.</Text>
              {!isNativeWearDate(input.wornOn)&&<Text accessibilityLiveRegion="polite" style={styles.error}>Enter a valid date, no later than today.</Text>}
              {!moving&&!single&&<>
                <Text style={styles.label}>Outfit name · optional</Text>
                <TextInput accessibilityLabel="Outfit name, optional" value={input.name} onChangeText={name=>patch({name})} maxLength={2000}
                  placeholder="e.g. Monday in the city" placeholderTextColor="#756B5C" editable={!editingDisabled} style={styles.input}/>
              </>}
            </View>
            {!moving&&<>
              <View style={shared.card}>
                <Text accessibilityRole="header" style={shared.cardTitle}>{single?'Selected piece':'Selected pieces · '+input.itemIds.length+' / 64'}</Text>
                {input.itemIds.length===0&&<Text style={shared.body}>Choose {single?'one piece':'the pieces you wore'} below.</Text>}
                {input.itemIds.map(id=>{
                  const garment=byId.get(id);
                  return <View key={id} style={styles.selection}>
                    <Text style={[shared.body,styles.grow]}>{garment?.item.name??'Piece no longer available · '+id}</Text>
                    <NativeButton secondary label="Remove" accessibilityLabel={'Remove '+(garment?.item.name??'unavailable piece')+' from selection'} disabled={editingDisabled} onPress={()=>choose(id)}/>
                  </View>;
                })}
                {single&&<Text style={shared.body}>A piece has one wear record per date. Logging it again keeps that date independently of any outfit record.</Text>}
              </View>
              <View style={shared.card}>
                <Text accessibilityRole="header" style={shared.cardTitle}>Your wardrobe</Text>
                <TextInput accessibilityLabel="Search pieces to record as worn" value={search} onChangeText={value=>{setSearch(value);setShown(12);}}
                  placeholder="Search name, category or brand" placeholderTextColor="#756B5C" style={styles.input}/>
                {!matching.length&&<Text style={shared.body}>{wardrobe.length?'No pieces match your search.':'Add a piece to your wardrobe before recording wear.'}</Text>}
                {matching.slice(0,shown).map(garment=>{
                  const checked=input.itemIds.includes(garment.item.id),unavailable=editingDisabled||(!single&&!checked&&input.itemIds.length>=64);
                  return <Pressable key={garment.item.id} accessibilityRole={single?'radio':'checkbox'}
                    accessibilityLabel={garment.item.name+', '+garment.categoryLabel} accessibilityState={{checked,disabled:unavailable}}
                    disabled={unavailable} onPress={()=>choose(garment.item.id)} style={[styles.garment,checked&&styles.selected,unavailable&&styles.muted]}>
                    <GarmentPhoto url={photos[garment.item.id]} label={garment.categoryLabel} color={garment.item.color}/>
                    <View style={styles.grow}><Text style={styles.name}>{garment.item.name}</Text><Text style={styles.detail}>{garment.categoryLabel}{garment.brand?' · '+garment.brand:''}</Text>
                      <Text style={styles.detail}>{checked?'Selected':'Select piece'}</Text></View>
                  </Pressable>;
                })}
                {matching.length>shown&&<NativeButton secondary label={'Show more pieces ('+(matching.length-shown)+' remaining)'} onPress={()=>setShown(value=>value+12)}/>}
              </View>
            </>}
            {(draft.reviewRequired||changed)&&!busy&&!completed&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>{draft.problem==='plannerLinked'
                ?'This outfit belongs to your Weekly Planner. Undo its worn marker there before changing it.'
                :changed||draft.problem==='changed'?'Your history changed. Review the refreshed records before continuing with this draft.'
                :'The save could not be confirmed. A record may already be saved. Review your latest history before trying again.'}</Text>
              <NativeButton secondary label="Review saved history" disabled={loading||error} onPress={props.onReviewSaved}/>
            </View>}
            {!valid&&!moving&&!editingDisabled&&<Text style={styles.detail}>Choose {single?'one current wardrobe piece':'1–64 current wardrobe pieces'} and a valid date. Use a single line of ordinary text for the optional name.</Text>}
            <NativeButton label={busy?'Saving…':loading?'Refreshing your account…':moving?'Save date':single?'Save garment wear':'Save outfit wear'} disabled={disabled} onPress={props.onSave}/>
            <NativeButton secondary label="Cancel" disabled={busy} onPress={close}/>
          </>}
        </Screen>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

const styles=StyleSheet.create({
  root:{flex:1,backgroundColor:'#F7F6F1'},flex:{flex:1},grow:{flex:1,minWidth:0,gap:5},
  topbar:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:20,paddingVertical:8,gap:12},
  brand:{color:'#756B5C',fontSize:11,fontWeight:'600',letterSpacing:2},label:{fontSize:13,fontWeight:'600',color:'#243247'},
  input:{minHeight:48,borderWidth:1,borderColor:'#DED9CE',borderRadius:6,paddingHorizontal:12,paddingVertical:12,color:'#243247',backgroundColor:'#FFFEFA',fontSize:16},
  selection:{flexDirection:'row',alignItems:'center',gap:12},garment:{flexDirection:'row',gap:12,alignItems:'center',padding:10,borderWidth:1,borderColor:'#E5E1D8',borderRadius:6},
  selected:{backgroundColor:'#EEE9DF',borderColor:'#8F816B'},name:{fontSize:14,fontWeight:'500',color:'#243247'},
  detail:{fontSize:12,lineHeight:18,color:'#756B5C'},error:{fontSize:14,lineHeight:21,color:'#9B3C32'},notice:{fontSize:14,lineHeight:21,color:'#243247'},muted:{opacity:.55},
});
