import {useMemo,useState} from 'react';
import {KeyboardAvoidingView,Modal,Platform,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {isValidHex,normalizeHex} from '@swatchwell/color-engine';
import {PROFILE_CATEGORIES,PROFILE_COLOUR_LIMIT,PROFILE_EXCLUSION_LIMIT,PROFILE_FORMALITIES,normalizeProfileInput,type ProfileInput,type StyleProfile} from '@swatchwell/outfit-engine';
import Screen,{styles as shared} from './Screen';
import {ChoiceGroup,NativeButton} from './NativeControls';
import {CATEGORY_LABELS,type NativeGarment} from '../lib/native-style-data';
import {sameNativeProfile} from '../lib/native-profile-model';

export const FORMALITY_LABELS={relaxed:'Relaxed',casual:'Casual',smart:'Smart casual',formal:'Formal',sport:'Sport'} as const;
const baseColours=['#20334a','#f4eee4','#3d3430','#71806a','#b88b62','#788b9e'];

interface EditorProps {
  visible:boolean;
  initial:ProfileInput;
  draft:ProfileInput;
  colour:string;
  original:StyleProfile|null;
  profiles:StyleProfile[];
  wardrobe:NativeGarment[];
  busy:boolean;
  loading:boolean;
  error:boolean;
  reviewRequired:boolean;
  defaultChanged:boolean;
  onConfirmDefault:()=>void;
  onSave:(input:ProfileInput)=>void;
  onPatch:(value:Partial<ProfileInput>)=>void;
  onColourChange:(value:string)=>void;
  onCancel:()=>void;
  onReviewSaved:()=>void;
  onReload:()=>void;
  onReplaceWithSaved:(profile:StyleProfile)=>void;
}

function Toggle({label,checked,disabled,onChange,detail}:{label:string;checked:boolean;disabled:boolean;onChange:()=>void;detail?:string}){
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityHint={detail}
    accessibilityState={{checked,disabled}} disabled={disabled} onPress={onChange}
    style={({pressed})=>[styles.toggle,checked&&styles.selected,(pressed||disabled)&&styles.muted]}>
    <Text accessible={false} style={[styles.check,checked&&styles.selectedText]}>{checked?'✓':'○'}</Text>
    <View style={styles.flex}><Text style={[styles.toggleText,checked&&styles.selectedText]}>{label}</Text>
      {detail&&<Text style={[styles.detail,checked&&styles.selectedText]}>{detail}</Text>}</View>
  </Pressable>;
}

/** Kept mounted while the saved list is reviewed, so an uncertain response
 * never silently discards a draft or automatically replays its mutation. */
export default function NativeProfileEditor(props:EditorProps){
  const {visible,initial,draft,colour,original,profiles,wardrobe,busy,loading,error,reviewRequired,defaultChanged}=props;
  const [search,setSearch]=useState('');
  const [shown,setShown]=useState(30);
  const [discarding,setDiscarding]=useState(false);
  const editingDisabled=busy||reviewRequired;
  const latest=original?profiles.find(profile=>profile.id===original.id):undefined;
  const changed=Boolean(original&&!sameNativeProfile(original,latest));
  const duplicate=profiles.some(profile=>profile.id!==original?.id&&profile.name===draft.name.trim());
  const pending=colour.trim();
  const pendingHex=pending&&isValidHex(pending)?normalizeHex(pending):null;
  const colourFull=Boolean(pendingHex&&!draft.preferred_colours.includes(pendingHex)&&draft.preferred_colours.length>=PROFILE_COLOUR_LIMIT);
  const colourInvalid=Boolean(pending&&!pendingHex);
  const input=normalizeProfileInput(pendingHex&&!colourFull?{...draft,preferred_colours:[...new Set([...draft.preferred_colours,pendingHex])]}:draft);
  const saveDisabled=editingDisabled||loading||error||changed||defaultChanged||duplicate||!input||colourInvalid||colourFull;
  const dirty=JSON.stringify(draft)!==JSON.stringify(initial)||Boolean(pending);
  const suggestions=useMemo(()=>[...new Set([...wardrobe.map(garment=>garment.item.color),...baseColours])].slice(0,12),[wardrobe]);
  const availableIds=useMemo(()=>new Set(wardrobe.map(garment=>garment.item.id)),[wardrobe]);
  const missingExclusions=draft.excluded_item_ids.filter(id=>!availableIds.has(id)).length;
  const matches=useMemo(()=>{
    const query=search.trim().toLowerCase();
    return wardrobe.filter(garment=>!query||[garment.item.name,garment.brand,CATEGORY_LABELS[garment.item.category]].some(value=>value.toLowerCase().includes(query)));
  },[wardrobe,search]);

  function patch(value:Partial<ProfileInput>){if(!editingDisabled)props.onPatch(value);}
  function requestClose(){if(!busy){if(dirty)setDiscarding(true);else props.onCancel();}}
  function addColour(value:string){
    if(editingDisabled||!isValidHex(value))return;
    const hex=normalizeHex(value);
    if(draft.preferred_colours.includes(hex)){props.onColourChange('');return;}
    if(draft.preferred_colours.length>=PROFILE_COLOUR_LIMIT)return;
    patch({preferred_colours:[...draft.preferred_colours,hex]});props.onColourChange('');
  }

  return <Modal visible={visible} animationType="none" onRequestClose={requestClose}>
    <SafeAreaView style={styles.root} accessibilityViewIsModal>
      <View style={styles.topbar}><Text style={styles.eyebrow}>SWATCHWELL</Text><NativeButton secondary label="Close" disabled={busy} onPress={requestClose}/></View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':'height'}>
        <Screen eyebrow="Style preferences" title={original?'Edit your profile.':'Make it your own.'}
          subtitle="Use these preferences in Outfits and your weekly planner."
          refreshing={loading} onRefresh={busy?undefined:props.onReload}>
          {discarding?<View style={shared.card}>
            <Text accessibilityRole="header" style={shared.cardTitle}>Discard this draft?</Text>
            <Text style={shared.body}>Your unsaved changes will be lost.</Text>
            <NativeButton label="Keep editing" onPress={()=>setDiscarding(false)}/>
            <NativeButton secondary label="Discard draft" onPress={props.onCancel}/>
          </View>:<>
            {reviewRequired&&!busy&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>Your save could not be confirmed. Review the saved profiles before trying again; the change may already have been saved.</Text>
              <NativeButton label="Review saved profiles" disabled={busy} onPress={props.onReviewSaved}/>
            </View>}
            {error&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>The latest profiles could not be loaded. Your draft is kept here. Reload before saving.</Text>
              <NativeButton secondary label="Reload profiles" disabled={busy||loading} onPress={props.onReload}/>
            </View>}
            {changed&&!loading&&!error&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>{latest?'This profile changed while you were editing. Review the saved version before making further changes.':'This profile is no longer available. Review your saved profiles before continuing.'}</Text>
              {latest&&<NativeButton secondary label="Replace draft with saved version" disabled={busy} onPress={()=>props.onReplaceWithSaved(latest)}/>}
              <NativeButton secondary label="Review saved profiles" disabled={busy} onPress={props.onReviewSaved}/>
            </View>}
            {defaultChanged&&!loading&&!error&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>Your saved default changed on another device. Review your profiles before choosing a new default.</Text>
              <NativeButton secondary label="Confirm my default choice" disabled={busy||changed||reviewRequired} onPress={props.onConfirmDefault}/>
              <NativeButton secondary label="Review saved profiles" disabled={busy} onPress={props.onReviewSaved}/>
            </View>}
            <View style={shared.card}>
              <Text style={styles.label}>Profile name</Text>
              <TextInput accessibilityLabel="Profile name" style={styles.input} value={draft.name} maxLength={48} editable={!editingDisabled}
                onChangeText={name=>patch({name})} placeholder="For example, Office days" placeholderTextColor="#756B5C" returnKeyType="done"/>
              {duplicate&&<Text accessibilityRole="alert" style={styles.error}>You already have a profile with this name. Choose a different name or edit the saved profile.</Text>}
              {!draft.name.trim()&&<Text style={styles.detail}>Enter a name to save this profile.</Text>}
              <ChoiceGroup label="Formality" options={PROFILE_FORMALITIES.map(value=>({value,label:FORMALITY_LABELS[value]}))}
                value={draft.formality} disabled={editingDisabled} onChange={formality=>patch({formality})}/>
              <Toggle label="Use as my default" checked={draft.is_default} disabled={editingDisabled} onChange={()=>patch({is_default:!draft.is_default})}
                detail="Used when you choose Saved default in Outfits or the weekly planner."/>
            </View>
            <View style={shared.card}>
              <Text accessibilityRole="header" style={shared.cardTitle}>Preferred categories</Text>
              <Text style={shared.body}>These preferences help rank your clothes. Other categories are still available.</Text>
              <View style={styles.choices}>{PROFILE_CATEGORIES.map(category=><View key={category} style={styles.category}><Toggle label={CATEGORY_LABELS[category]}
                checked={draft.preferred_categories.includes(category)} disabled={editingDisabled}
                onChange={()=>patch({preferred_categories:draft.preferred_categories.includes(category)?draft.preferred_categories.filter(value=>value!==category):[...draft.preferred_categories,category]})}/></View>)}</View>
            </View>
            <View style={shared.card}>
              <Text accessibilityRole="header" style={shared.cardTitle}>Preferred colours</Text>
              <Text style={shared.body}>{draft.preferred_colours.length} of {PROFILE_COLOUR_LIMIT} colours. Choose a swatch or enter a hex colour.</Text>
              {draft.preferred_colours.map(hex=><View key={hex} style={styles.colourRow}>
                <View style={[styles.swatch,{backgroundColor:hex}]}/><Text style={[styles.hex,styles.flex]}>{hex.toUpperCase()}</Text>
                <NativeButton secondary label="Remove" accessibilityLabel={'Remove preferred colour '+hex} disabled={editingDisabled}
                  onPress={()=>patch({preferred_colours:draft.preferred_colours.filter(value=>value!==hex)})}/>
              </View>)}
              <View style={styles.choices}>{suggestions.map(hex=>{
                const selected=draft.preferred_colours.includes(hex);
                const disabled=editingDisabled||(!selected&&draft.preferred_colours.length>=PROFILE_COLOUR_LIMIT);
                return <Pressable key={hex} accessibilityRole="checkbox" accessibilityLabel={'Prefer colour '+hex} accessibilityState={{checked:selected,disabled}}
                  disabled={disabled} onPress={()=>selected?patch({preferred_colours:draft.preferred_colours.filter(value=>value!==hex)}):addColour(hex)}
                  style={[styles.colourChoice,selected&&styles.colourSelected,disabled&&styles.muted]}>
                  <View style={[styles.swatch,{backgroundColor:hex}]}/><Text style={styles.hex}>{hex.toUpperCase()}{selected?' ✓':''}</Text>
                </Pressable>;
              })}</View>
              <Text style={styles.label}>Custom colour</Text>
              <TextInput accessibilityLabel="Custom colour hex code" value={colour} onChangeText={props.onColourChange} editable={!editingDisabled}
                placeholder="#20334A" placeholderTextColor="#756B5C" autoCapitalize="none" autoCorrect={false} maxLength={7} style={styles.input}
                returnKeyType="done" onSubmitEditing={()=>addColour(pending)}/>
              {colourInvalid&&<Text accessibilityRole="alert" style={styles.error}>Enter a valid colour such as #20334A.</Text>}
              {colourFull&&<Text accessibilityRole="alert" style={styles.error}>Remove a preferred colour before adding another.</Text>}
              <NativeButton secondary label="Add colour" disabled={editingDisabled||!pendingHex||colourFull} onPress={()=>addColour(pending)}/>
            </View>
            <View style={shared.card}>
              <Text accessibilityRole="header" style={shared.cardTitle}>Exclude specific pieces</Text>
              <Text style={shared.body}>{draft.excluded_item_ids.length} of {PROFILE_EXCLUSION_LIMIT} excluded. These pieces stay out of new suggestions. Pinned and worn outfits are kept.</Text>
              {missingExclusions>0&&<Text style={styles.detail}>{missingExclusions} previous exclusions are not in your current wardrobe. They are kept when you save.</Text>}
              {wardrobe.length===0?<Text style={shared.body}>Add clothes to your wardrobe to choose specific pieces.</Text>:<>
                <TextInput accessibilityLabel="Search wardrobe pieces" value={search} onChangeText={value=>{setSearch(value);setShown(30);}}
                  placeholder="Search name, brand or category" placeholderTextColor="#756B5C" style={styles.input} autoCorrect={false} editable={!editingDisabled}/>
                {matches.slice(0,shown).map(garment=>{
                  const {id,name,category}=garment.item,checked=draft.excluded_item_ids.includes(id);
                  return <Toggle key={id} label={name} detail={CATEGORY_LABELS[category]+(garment.brand?' · '+garment.brand:'')} checked={checked}
                    disabled={editingDisabled||(!checked&&draft.excluded_item_ids.length>=PROFILE_EXCLUSION_LIMIT)}
                    onChange={()=>patch({excluded_item_ids:checked?draft.excluded_item_ids.filter(value=>value!==id):[...draft.excluded_item_ids,id]})}/>;
                })}
                {matches.length===0&&<Text style={shared.body}>No pieces match your search.</Text>}
                {matches.length>shown&&<NativeButton secondary label={'Show more pieces ('+(matches.length-shown)+' remaining)'} onPress={()=>setShown(value=>value+30)}/>}
              </>}
            </View>
            <Text style={shared.body}>Formality is estimated from clothing categories. Your colour harmony scores stay the same.</Text>
            {((reviewRequired&&!busy)||(changed&&!loading&&!error))&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>{reviewRequired?'This save could not be confirmed. Review the saved profiles before trying again.':'The saved profile changed. Review it before continuing with this draft.'}</Text>
              <NativeButton secondary label="Review saved profiles" disabled={busy} onPress={props.onReviewSaved}/>
            </View>}
            <NativeButton label={busy?'Saving profile…':loading?'Refreshing profiles…':'Save profile'} disabled={saveDisabled} onPress={()=>{if(!saveDisabled&&input)props.onSave(input);}}/>
            <NativeButton secondary label="Cancel" disabled={busy} onPress={requestClose}/>
          </>}
        </Screen>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

const styles=StyleSheet.create({
  root:{flex:1,backgroundColor:'#F7F6F1'},
  flex:{flex:1,minWidth:0},
  topbar:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:20,paddingVertical:8,gap:12},
  eyebrow:{color:'#756B5C',fontSize:11,fontWeight:'600',letterSpacing:2},
  label:{fontSize:13,fontWeight:'600',color:'#243247'},
  input:{minHeight:48,borderWidth:1,borderColor:'#DED9CE',borderRadius:6,paddingHorizontal:12,paddingVertical:12,color:'#243247',backgroundColor:'#FFFEFA',fontSize:16},
  choices:{flexDirection:'row',flexWrap:'wrap',gap:8},
  category:{flexBasis:'45%',flexGrow:1},
  toggle:{minHeight:48,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:12,paddingVertical:12,borderWidth:1,borderColor:'#DED9CE',borderRadius:6},
  selected:{backgroundColor:'#243247',borderColor:'#243247'},
  check:{fontSize:18,color:'#756B5C'},
  toggleText:{fontSize:14,color:'#243247',fontWeight:'500'},
  selectedText:{color:'#FFFFFF'},
  detail:{fontSize:12,lineHeight:18,color:'#756B5C'},
  colourRow:{flexDirection:'row',alignItems:'center',gap:10},
  colourChoice:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,padding:8,borderRadius:6,borderWidth:1,borderColor:'#DED9CE'},
  colourSelected:{borderWidth:2,borderColor:'#243247'},
  swatch:{width:24,height:24,borderRadius:4,borderWidth:1,borderColor:'#D2C9BC'},
  hex:{fontSize:12,fontVariant:['tabular-nums'],color:'#243247'},
  error:{fontSize:14,lineHeight:21,color:'#9B3C32'},
  muted:{opacity:.55},
});
