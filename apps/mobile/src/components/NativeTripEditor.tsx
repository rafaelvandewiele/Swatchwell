import {useState} from 'react';
import {KeyboardAvoidingView,Modal,Platform,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {inclusiveTripDays,validateTrip,type TripInput,type TripType} from '@swatchwell/outfit-engine';
import type {NativeTravelEntry} from '../lib/native-travel-model';
import Screen,{styles as shared} from './Screen';
import {ChoiceGroup,NativeButton} from './NativeControls';

export const INITIAL_TRIP:TripInput={destination:'',startDate:'',endDate:'',tripType:'city',activities:['Sightseeing'],dressCode:'Smart casual',weather:''};
const activities=['Sightseeing','Dining','Business meetings','Beach','Hiking','Events','Travel days'];
const tripTypes:readonly {value:TripType;label:string}[]=[{value:'city',label:'City break'},{value:'business',label:'Business'},{value:'relaxing',label:'Relaxing'},{value:'outdoor',label:'Outdoor'}];
interface Props {
  visible:boolean;input:TripInput;initial:TripInput;existing:NativeTravelEntry|null;
  busy:boolean;loading:boolean;error:boolean;reviewRequired:boolean;wardrobeCount:number;missingCategories:string[];notice:string;
  onPatch:(value:Partial<TripInput>)=>void;onSave:()=>void;onCancel:()=>void;onReload:()=>void;onReviewSaved:()=>void;onOpenSaved:()=>void;
}

export default function NativeTripEditor(props:Props){
  const {visible,input,initial,existing,busy,loading,error,reviewRequired,wardrobeCount,notice}=props;
  const [discarding,setDiscarding]=useState(false);
  const invalid=validateTrip(input);
  const editingDisabled=busy||reviewRequired||Boolean(existing);
  const disabled=editingDisabled||loading||error||Boolean(invalid)||wardrobeCount===0;
  const dirty=JSON.stringify(input)!==JSON.stringify(initial);
  function patch(value:Partial<TripInput>){if(!editingDisabled)props.onPatch(value);}
  function close(){if(!busy){if(dirty)setDiscarding(true);else props.onCancel();}}
  return <Modal visible={visible} animationType="none" onRequestClose={close}>
    <SafeAreaView style={styles.root} accessibilityViewIsModal>
      <View style={styles.topbar}><Text style={styles.brand}>SWATCHWELL</Text><NativeButton secondary label="Close" disabled={busy} onPress={close}/></View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':'height'}>
        <Screen eyebrow="Travel capsule" title="Plan your next escape." subtitle="Build a packing list and outfits from the clothes you own."
          refreshing={loading} onRefresh={busy?undefined:props.onReload}>
          {discarding?<View style={shared.card}>
            <Text accessibilityRole="header" style={shared.cardTitle}>Discard this trip draft?</Text>
            <Text style={shared.body}>Your unsaved trip details will be cleared.</Text>
            <NativeButton label="Keep editing" onPress={()=>setDiscarding(false)}/>
            <NativeButton secondary label="Discard draft" onPress={props.onCancel}/>
          </View>:<>
            {existing&&<View style={shared.card}>
              <Text accessibilityRole="header" style={shared.cardTitle}>This trip is already saved.</Text>
              <Text style={shared.body}>{existing.plan.input.destination} · {existing.plan.input.startDate} – {existing.plan.input.endDate}</Text>
              <Text style={shared.body}>Open the saved trip to review it. This will close the current draft.</Text>
              <NativeButton label="Open saved trip" disabled={busy||loading||error} onPress={props.onOpenSaved}/>
            </View>}
            {error&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>Your latest wardrobe and trips could not be loaded. Your draft is kept here. Reload before creating a trip.</Text>
              <NativeButton secondary label="Reload trips and wardrobe" disabled={busy||loading} onPress={props.onReload}/>
            </View>}
            {notice&&<Text accessibilityLiveRegion="polite" style={styles.error}>{notice}</Text>}
            <View style={shared.card}>
              <Text accessibilityRole="header" style={shared.cardTitle}>Where and when</Text>
              <Text style={styles.label}>Destination</Text>
              <TextInput accessibilityLabel="Destination" value={input.destination} onChangeText={destination=>patch({destination})} maxLength={120}
                placeholder="e.g. Paris, France" placeholderTextColor="#756B5C" editable={!editingDisabled} style={styles.input}/>
              <Text style={styles.label}>Departure · YYYY-MM-DD</Text>
              <TextInput accessibilityLabel="Departure date, year month day" value={input.startDate} onChangeText={startDate=>patch({startDate})} maxLength={10}
                placeholder="YYYY-MM-DD" placeholderTextColor="#756B5C" autoCapitalize="none" autoCorrect={false} editable={!editingDisabled} style={styles.input}/>
              <Text style={styles.label}>Return · YYYY-MM-DD</Text>
              <TextInput accessibilityLabel="Return date, year month day" value={input.endDate} onChangeText={endDate=>patch({endDate})} maxLength={10}
                placeholder="YYYY-MM-DD" placeholderTextColor="#756B5C" autoCapitalize="none" autoCorrect={false} editable={!editingDisabled} style={styles.input}/>
              <Text style={shared.body}>{invalid?'Plan up to 31 days, including departure and return.':inclusiveTripDays(input.startDate,input.endDate).length+' days, including departure and return.'}</Text>
            </View>
            <View style={shared.card}>
              <Text accessibilityRole="header" style={shared.cardTitle}>The feel of your trip</Text>
              <ChoiceGroup label="Trip type" options={tripTypes} value={input.tripType} onChange={tripType=>patch({tripType})} disabled={editingDisabled}/>
              <ChoiceGroup label="Dress code" options={['Casual','Smart casual','Formal'].map(value=>({value,label:value}))} value={input.dressCode} onChange={dressCode=>patch({dressCode})} disabled={editingDisabled}/>
              <Text style={styles.label}>Expected activities</Text>
              <View style={styles.activities}>{activities.map(activity=>{
                const checked=input.activities.includes(activity);
                return <Pressable key={activity} accessibilityRole="checkbox" accessibilityLabel={activity} accessibilityState={{checked,disabled:editingDisabled}}
                  disabled={editingDisabled} onPress={()=>patch({activities:checked?input.activities.filter(value=>value!==activity):[...input.activities,activity]})}
                  style={[styles.activity,checked&&styles.selected,editingDisabled&&styles.muted]}>
                  <Text style={[styles.activityText,checked&&styles.selectedText]}>{checked?'✓ ':''}{activity}</Text>
                </Pressable>;
              })}</View>
              <Text style={styles.label}>Expected weather · optional</Text>
              <TextInput accessibilityLabel="Expected weather, optional" value={input.weather} onChangeText={weather=>patch({weather})} maxLength={200}
                placeholder="e.g. 12–18°C, changeable" placeholderTextColor="#756B5C" editable={!editingDisabled} style={styles.input}/>
              <Text style={shared.body}>Enter your own weather expectation. This helps suggest layers; it is not a forecast.</Text>
            </View>
            <Text style={shared.body}>Creating a trip saves its details, daily outfits and packing list to your account. Your full wardrobe is used, with sensible reuse of pieces across days.</Text>
            {!loading&&!error&&wardrobeCount>0&&props.missingCategories.length>0&&<View style={shared.card}>
              <Text style={shared.body}>Your wardrobe has no pieces in these categories: {props.missingCategories.join(', ')}.</Text>
              <Text style={shared.body}>You can still create a packing list from the available pieces. A top and trousers are needed for outfit suggestions.</Text>
            </View>}
            {!loading&&!error&&wardrobeCount===0&&<Text accessibilityRole="alert" style={styles.error}>Add clothes to your wardrobe before creating a packing list.</Text>}
            {invalid&&!reviewRequired&&!existing&&<Text accessibilityLiveRegion="polite" style={styles.detail}>{invalid}</Text>}
            {reviewRequired&&!busy&&!existing&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>The save could not be confirmed. Your trip may already be saved. Review the latest trips before trying again.</Text>
              <NativeButton secondary label="Review saved trips" onPress={props.onReviewSaved}/>
            </View>}
            <NativeButton label={busy?'Creating your trip…':loading?'Refreshing your account…':'Create and save trip'} disabled={disabled} onPress={props.onSave}/>
            <NativeButton secondary label="Cancel" disabled={busy} onPress={close}/>
          </>}
        </Screen>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

const styles=StyleSheet.create({
  root:{flex:1,backgroundColor:'#F7F6F1'},flex:{flex:1},
  topbar:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:20,paddingVertical:8,gap:12},
  brand:{color:'#756B5C',fontSize:11,fontWeight:'600',letterSpacing:2},
  label:{fontSize:13,fontWeight:'600',color:'#243247'},
  input:{minHeight:48,borderWidth:1,borderColor:'#DED9CE',borderRadius:6,paddingHorizontal:12,paddingVertical:12,color:'#243247',backgroundColor:'#FFFEFA',fontSize:16},
  activities:{flexDirection:'row',flexWrap:'wrap',gap:8},
  activity:{minHeight:46,maxWidth:'100%',justifyContent:'center',padding:12,borderWidth:1,borderColor:'#DED9CE',borderRadius:6},
  activityText:{fontSize:13,color:'#243247'},selected:{backgroundColor:'#243247',borderColor:'#243247'},selectedText:{color:'#FFFFFF'},
  detail:{fontSize:12,lineHeight:18,color:'#756B5C'},error:{fontSize:14,lineHeight:21,color:'#9B3C32'},muted:{opacity:.55},
});
