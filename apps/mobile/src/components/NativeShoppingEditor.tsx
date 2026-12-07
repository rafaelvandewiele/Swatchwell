import {useEffect,useMemo,useRef,useState} from 'react';
import {Image,KeyboardAvoidingView,Modal,Platform,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import {isValidHex,normalizeHex} from '@swatchwell/color-engine';
import {MAX_EXTRA_COLORS,SHOPPING_CATEGORIES,SHORTLIST_LIMIT,checkShoppingItem,parsePrice,type ShoppingDraft,type ShoppingItem,type ShoppingResult} from '@swatchwell/outfit-engine';
import {GARMENT_PATTERNS,PATTERN_LABELS} from '@swatchwell/shared';
import {CATEGORY_LABELS} from '../lib/native-style-data';
import {resolveNativeShoppingDraft,sameNativeShoppingEntry,sameNativeShoppingItem,type NativeShoppingEntry} from '../lib/native-shopping-model';
import type {NativeShoppingSnapshot} from '../lib/native-shopping-store';
import Screen,{styles as shared} from './Screen';
import {ChoiceGroup,NativeButton} from './NativeControls';
import NativeShoppingResults from './NativeShoppingResults';

const baseColours=['#20334a','#f4eee4','#3d3430','#71806a','#b88b62','#788b9e'];
interface EditorProps {
  visible:boolean;original:NativeShoppingEntry|null;initial:ShoppingDraft;draft:ShoppingDraft;
  colour:string;photo:string|null;snapshot:NativeShoppingSnapshot|null;
  busy:boolean;loading:boolean;error:boolean;reviewRequired:boolean;
  onPatch:(value:Partial<ShoppingDraft>)=>void;onColourChange:(value:string)=>void;onPhotoChange:(value:string|null)=>void;
  onSave:(item:ShoppingItem)=>void;onCancel:()=>void;onReload:()=>void;onReviewSaved:()=>void;
  onReplaceWithSaved:(entry:NativeShoppingEntry)=>void;
}
interface Analysis {snapshot:NativeShoppingSnapshot;item:ShoppingItem;result:ShoppingResult}

export default function NativeShoppingEditor(props:EditorProps){
  const {visible,original,initial,draft,colour,photo,snapshot,busy,loading,error,reviewRequired}=props;
  const [discarding,setDiscarding]=useState(false);
  const [analysis,setAnalysis]=useState<Analysis|null>(null);
  const [showResult,setShowResult]=useState(false);
  const [picking,setPicking]=useState(false);
  const [photoError,setPhotoError]=useState('');
  const pickerRef=useRef<{active:boolean;busy:boolean}|null>(null);
  useEffect(()=>{
    const scope={active:true,busy:false};pickerRef.current=scope;
    return()=>{scope.active=false;if(pickerRef.current===scope)pickerRef.current=null;};
  },[]);
  const item=resolveNativeShoppingDraft(draft,colour);
  const latest=original?snapshot?.shortlist.find(entry=>entry.id===original.id):undefined;
  const changed=Boolean(original&&snapshot&&!sameNativeShoppingEntry(original,latest));
  const editingDisabled=busy||picking||reviewRequired;
  const checkDisabled=editingDisabled||loading||error||!snapshot||!item;
  const full=Boolean(!original&&snapshot&&snapshot.shortlistCount>=SHORTLIST_LIMIT);
  const saveDisabled=checkDisabled||changed||full;
  const pending=colour.trim();
  const pendingHex=pending&&isValidHex(pending)?normalizeHex(pending):null;
  const mainHex=isValidHex(draft.color)?normalizeHex(draft.color):null;
  const extraColours=[...new Set(draft.extraColors.map(normalizeHex))].filter(hex=>hex!==mainHex);
  const colourFull=Boolean(pendingHex&&pendingHex!==mainHex&&!extraColours.includes(pendingHex)&&extraColours.length>=MAX_EXTRA_COLORS);
  const suggestions=useMemo(()=>[...new Set([...(snapshot?.wardrobe.map(garment=>garment.item.color)??[]),...baseColours])].slice(0,12),[snapshot]);
  const dirty=JSON.stringify(draft)!==JSON.stringify(initial)||Boolean(pending)||Boolean(photo);
  const result=analysis&&analysis.snapshot===snapshot&&item&&sameNativeShoppingItem(analysis.item,item)&&!loading&&!error?analysis.result:null;

  function patch(value:Partial<ShoppingDraft>){if(!editingDisabled){props.onPatch(value);setAnalysis(null);setShowResult(false);}}
  function changeColour(value:string){if(!editingDisabled){props.onColourChange(value);setAnalysis(null);setShowResult(false);}}
  function requestClose(){if(!busy&&!picking){if(dirty)setDiscarding(true);else props.onCancel();}}
  function addColour(){
    if(editingDisabled||!pendingHex||colourFull)return;
    if(pendingHex!==mainHex&&!extraColours.includes(pendingHex))patch({extraColors:[...extraColours,pendingHex]});
    props.onColourChange('');
  }
  function check(){
    if(checkDisabled||!snapshot||!item)return;
    setAnalysis({snapshot,item,result:checkShoppingItem(snapshot.wardrobe.map(garment=>garment.item),item,snapshot.season)});
    setShowResult(true);
  }
  async function choosePhoto(){
    const scope=pickerRef.current;if(editingDisabled||!scope?.active||scope.busy)return;
    scope.busy=true;setPicking(true);setPhotoError('');
    try{
      // The system picker grants this selection only. No library-wide access,
      // upload, colour extraction or persisted shortlist photo is requested.
      const selected=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:false,quality:1,exif:false});
      if(!scope.active||selected.canceled||!selected.assets[0])return;
      const asset=selected.assets[0],mime=asset.mimeType==='image/jpg'?'image/jpeg':asset.mimeType;
      if(asset.fileSize!==undefined&&asset.fileSize>10*1024*1024){setPhotoError('Choose a photo under 10 MB.');return;}
      if((mime&&!['image/jpeg','image/png','image/webp','image/heic'].includes(mime))||! /^(file:|content:|blob:)/.test(asset.uri)){
        setPhotoError('Choose a JPEG, PNG, WebP or HEIC photo from your device.');return;
      }
      props.onPhotoChange(asset.uri);
    }catch{if(scope.active)setPhotoError('The selected photo could not be opened. Please try again.');}
    finally{scope.busy=false;if(scope.active)setPicking(false);}
  }

  return <Modal visible={visible} animationType="none" onRequestClose={requestClose}>
    <SafeAreaView style={styles.root} accessibilityViewIsModal>
      <View style={styles.topbar}><Text style={styles.eyebrow}>SWATCHWELL</Text><NativeButton secondary label="Close" disabled={busy||picking} onPress={requestClose}/></View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':'height'}>
        <Screen key={showResult?'result':'details'} eyebrow="Shopping check" title={showResult?'How it fits your wardrobe.':original?'Review this piece.':'Before you buy.'}
          subtitle={showResult?'Explore combinations with your own clothes.':'Add the details of a piece you are considering.'}
          refreshing={loading} onRefresh={busy||picking?undefined:props.onReload}>
          {discarding?<View style={shared.card}>
            <Text accessibilityRole="header" style={shared.cardTitle}>Discard this draft?</Text>
            <Text style={shared.body}>Your unsaved details and local photo preview will be cleared.</Text>
            <NativeButton label="Keep editing" onPress={()=>setDiscarding(false)}/>
            <NativeButton secondary label="Discard draft" onPress={props.onCancel}/>
          </View>:<>
            {reviewRequired&&!busy&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>Your save could not be confirmed. It may already be on your shortlist. Review the saved items before trying again.</Text>
              <NativeButton label="Review shortlist" onPress={props.onReviewSaved}/>
            </View>}
            {error&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>Your latest wardrobe and shortlist could not be loaded. Your draft is kept here. Reload before checking or saving.</Text>
              <NativeButton secondary label="Reload wardrobe and shortlist" disabled={busy||loading||picking} onPress={props.onReload}/>
            </View>}
            {changed&&!loading&&!error&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>{latest?'This saved item changed while you were editing. Review the saved version before making further changes.':'This item is no longer in the latest shortlist. Review the list before continuing.'}</Text>
              {latest&&<NativeButton secondary label="Use saved version" disabled={busy||picking} onPress={()=>props.onReplaceWithSaved(latest)}/>}
              <NativeButton secondary label="Review shortlist" disabled={busy||picking} onPress={props.onReviewSaved}/>
            </View>}
            {showResult?<>
              {result?<NativeShoppingResults result={result} photos={snapshot?.photos??{}} photo={photo}/>:<View style={shared.card}>
                <Text accessibilityLiveRegion="polite" style={shared.body}>{loading?'Refreshing your wardrobe…':error?'Results are paused until the latest data is available.':'Your wardrobe was refreshed. Run the check again to see current examples.'}</Text>
                <NativeButton label="Check again" disabled={checkDisabled} onPress={check}/>
              </View>}
              <NativeButton secondary label="Edit item details" disabled={busy||picking} onPress={()=>setShowResult(false)}/>
            </>:<>
              <View style={shared.card}>
                <Text accessibilityRole="header" style={shared.cardTitle}>The piece you are considering</Text>
                <Text style={styles.label}>Name · required</Text>
                <TextInput accessibilityLabel="Item name, required" value={draft.name} onChangeText={name=>patch({name})} maxLength={70}
                  placeholder="e.g. Navy linen shirt" placeholderTextColor="#756B5C" editable={!editingDisabled} style={styles.input}/>
                <ChoiceGroup label="Category" options={SHOPPING_CATEGORIES.map(value=>({value,label:CATEGORY_LABELS[value]}))} value={draft.category} onChange={category=>patch({category})} disabled={editingDisabled}/>
                <Text style={styles.label}>Brand · optional</Text>
                <TextInput accessibilityLabel="Brand, optional" value={draft.brand} onChangeText={brand=>patch({brand})} maxLength={50} editable={!editingDisabled} style={styles.input}/>
                <Text style={styles.label}>Price in EUR · optional</Text>
                <TextInput accessibilityLabel="Price in euros, optional" value={draft.price} onChangeText={price=>patch({price})} maxLength={10}
                  inputMode="decimal" placeholder="29.95 or 29,95" placeholderTextColor="#756B5C" editable={!editingDisabled} style={styles.input}/>
                {parsePrice(draft.price)===undefined&&<Text accessibilityRole="alert" style={styles.error}>Enter a price from 0 to 1,000,000 euros, using at most two decimal places.</Text>}
              </View>
              <View style={shared.card}>
                <Text accessibilityRole="header" style={shared.cardTitle}>Colour and pattern</Text>
                <Text style={styles.label}>Main colour · hex code</Text>
                <View style={styles.colourRow}><View style={[styles.swatch,{backgroundColor:isValidHex(draft.color)?draft.color:'#E5E1D8'}]}/>
                  <TextInput accessibilityLabel="Main colour hex code" value={draft.color} onChangeText={color=>patch({color})} maxLength={7}
                    placeholder="#20334A" placeholderTextColor="#756B5C" autoCapitalize="none" autoCorrect={false} editable={!editingDisabled} style={[styles.input,styles.flex]}/></View>
                {!isValidHex(draft.color)&&<Text accessibilityRole="alert" style={styles.error}>Enter a valid colour such as #20334A.</Text>}
                <View style={styles.colours}>{suggestions.map(hex=><Pressable key={hex} accessibilityRole="radio" accessibilityLabel={'Main colour '+hex.toUpperCase()}
                  accessibilityState={{checked:mainHex===hex,disabled:editingDisabled}} disabled={editingDisabled} onPress={()=>patch({color:hex})}
                  style={[styles.colourChoice,mainHex===hex&&styles.selected,editingDisabled&&styles.muted]}>
                  <View style={[styles.swatch,{backgroundColor:hex}]}/><Text style={styles.hex}>{hex.toUpperCase()}</Text>
                </Pressable>)}</View>
                <ChoiceGroup label="Pattern" options={GARMENT_PATTERNS.map(value=>({value,label:PATTERN_LABELS[value]}))} value={draft.pattern} onChange={pattern=>patch({pattern})} disabled={editingDisabled}/>
                <Text style={styles.label}>Extra colours · up to {MAX_EXTRA_COLORS}</Text>
                {draft.extraColors.map((hex,index)=><View key={index} style={styles.colourRow}>
                  <View style={[styles.swatch,{backgroundColor:hex}]}/><Text style={[styles.hex,styles.flex]}>{hex.toUpperCase()}</Text>
                  <NativeButton secondary label="Remove" accessibilityLabel={'Remove extra colour '+hex.toUpperCase()} disabled={editingDisabled} onPress={()=>patch({extraColors:draft.extraColors.filter((_,position)=>position!==index)})}/>
                </View>)}
                <TextInput accessibilityLabel="Extra colour hex code" value={colour} onChangeText={changeColour} maxLength={7}
                  placeholder="#E4D8C6" placeholderTextColor="#756B5C" autoCapitalize="none" autoCorrect={false} editable={!editingDisabled} style={styles.input}
                  returnKeyType="done" onSubmitEditing={addColour}/>
                {pending&&!pendingHex&&<Text accessibilityRole="alert" style={styles.error}>Enter a valid extra colour or clear this field.</Text>}
                {colourFull&&<Text accessibilityRole="alert" style={styles.error}>Remove an extra colour before adding another.</Text>}
                <NativeButton secondary label="Add extra colour" disabled={editingDisabled||!pendingHex||colourFull} onPress={addColour}/>
              </View>
              <View style={shared.card}>
                <Text accessibilityRole="header" style={shared.cardTitle}>Photo preview · optional</Text>
                <Text style={shared.body}>The photo is shown only in this draft and its examples. It is not uploaded, analysed or saved to your shortlist.</Text>
                <NativeButton secondary label={picking?'Opening photos…':photo?'Choose another photo':'Choose a photo'} disabled={editingDisabled} onPress={()=>void choosePhoto()}/>
                {photoError&&<Text accessibilityRole="alert" style={styles.error}>{photoError}</Text>}
                {photo&&<><Image source={{uri:photo}} style={styles.photo} resizeMode="contain" accessibilityLabel="Proposed item, local photo preview"/>
                  <NativeButton secondary label="Remove photo preview" disabled={editingDisabled} onPress={()=>props.onPhotoChange(null)}/></>}
              </View>
              <NativeButton label={loading?'Refreshing wardrobe…':'Check with my wardrobe'} disabled={checkDisabled} onPress={check}/>
            </>}
            <Text style={shared.body}>Fit, fabric, budget and personal preference also matter. This check does not purchase anything or add a piece to your wardrobe.</Text>
            {full&&<Text style={styles.detail}>You can check new pieces here. To save another, remove an item from your {SHORTLIST_LIMIT}-item shortlist first.</Text>}
            {((reviewRequired&&!busy)||(changed&&!loading&&!error))&&<View style={shared.card}>
              <Text accessibilityRole="alert" style={styles.error}>{reviewRequired?'This save could not be confirmed. Review the shortlist before trying again; the item may already be saved.':'The saved item changed. Review the shortlist before continuing with this draft.'}</Text>
              <NativeButton secondary label="Review shortlist" disabled={busy||picking} onPress={props.onReviewSaved}/>
            </View>}
            <NativeButton label={busy?'Saving…':original?'Update saved item':'Save to shortlist'} disabled={saveDisabled} onPress={()=>{if(!saveDisabled&&item)props.onSave(item);}}/>
            <NativeButton secondary label="Cancel" disabled={busy||picking} onPress={requestClose}/>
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
  colours:{flexDirection:'row',flexWrap:'wrap',gap:8},
  colourRow:{flexDirection:'row',alignItems:'center',gap:10},
  colourChoice:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,padding:8,borderRadius:6,borderWidth:1,borderColor:'#DED9CE'},
  selected:{borderWidth:2,borderColor:'#243247'},
  swatch:{width:24,height:24,borderRadius:4,borderWidth:1,borderColor:'#D2C9BC'},
  hex:{fontSize:12,fontVariant:['tabular-nums'],color:'#243247'},
  detail:{fontSize:12,lineHeight:18,color:'#756B5C'},
  error:{fontSize:14,lineHeight:21,color:'#9B3C32'},
  muted:{opacity:.55},
  photo:{width:'100%',height:240,borderRadius:8,backgroundColor:'#F1EEE7'},
});
