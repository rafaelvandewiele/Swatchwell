import {useCallback,useMemo,useRef,useState,type Dispatch,type SetStateAction} from 'react';
import {ActivityIndicator,Modal,StyleSheet,Text,TextInput,View} from 'react-native';
import {useRouter} from 'expo-router';
import {SHORTLIST_LIMIT,initialDraft,toDraft,type ShoppingDraft,type ShoppingItem} from '@swatchwell/outfit-engine';
import {PATTERN_LABELS} from '@swatchwell/shared';
import NativePremiumGate from '../../components/NativePremiumGate';
import NativeShoppingEditor from '../../components/NativeShoppingEditor';
import {ShoppingSwatches} from '../../components/NativeShoppingResults';
import {NativeButton} from '../../components/NativeControls';
import Screen,{styles as shared} from '../../components/Screen';
import {loadNativeShopping,saveNativeShopping,deleteNativeShopping} from '../../lib/native-shopping-store';
import {sameNativeShoppingEntry,type NativeShoppingEntry} from '../../lib/native-shopping-model';
import {CATEGORY_LABELS} from '../../lib/native-style-data';
import {useNativePremiumResource} from '../../lib/use-native-premium-resource';
import {useNativeAccount} from '../../lib/native-account';

const subtitle='See how a piece you are considering works with the clothes you already own.';
const tables=['user_shopping_shortlist','user_style_data'];
interface Editor {
  key:number;original:NativeShoppingEntry|null;initial:ShoppingDraft;draft:ShoppingDraft;
  colour:string;photo:string|null;open:boolean;reviewRequired:boolean;
}
const price=(cents:number)=>new Intl.NumberFormat('en-BE',{style:'currency',currency:'EUR'}).format(cents/100);

export default function ShoppingScreen(){
  const {account,plan,isCurrentAccount}=useNativeAccount();
  const owner=account&&isCurrentAccount(account.id)&&plan?.premium!==false?account.id:null;
  return <ShoppingFeature key={owner??'no-account'} owner={owner}/>;
}

function ShoppingFeature({owner}:{owner:string|null}){
  const {isCurrentAccount}=useNativeAccount();
  // Keep the draft in this account-keyed parent during a temporary gate error.
  // All private UI remains behind the gate; nothing is persisted to the device.
  const [editor,setEditor]=useState<Editor|null>(null);
  const sequence=useRef(0);
  const updateEditor:Dispatch<SetStateAction<Editor|null>>=value=>{
    if(owner&&isCurrentAccount(owner))setEditor(value);
  };
  return <NativePremiumGate feature="Shopping check" description={subtitle}>{accountId=>
    <ShoppingContent key={accountId} accountId={accountId} editor={owner===accountId?editor:null}
      setEditor={updateEditor} nextEditorKey={()=>++sequence.current}/>
  }</NativePremiumGate>;
}

function ShoppingContent({accountId,editor,setEditor,nextEditorKey}:{accountId:string;editor:Editor|null;setEditor:Dispatch<SetStateAction<Editor|null>>;nextEditorKey:()=>number}){
  const router=useRouter();
  const loader=useCallback((current:()=>boolean)=>loadNativeShopping(accountId,current),[accountId]);
  const resource=useNativePremiumResource(accountId,'shopping',loader,tables);
  const [deleteTarget,setDeleteTarget]=useState<NativeShoppingEntry|null>(null);
  const [search,setSearch]=useState('');
  const [shown,setShown]=useState(20);
  const shortlist=resource.data?.shortlist;
  const count=resource.data?.shortlistCount??0;
  const disabled=!resource.data||resource.loading||resource.busy||resource.error;
  const actionsDisabled=disabled||Boolean(editor)||Boolean(deleteTarget);
  const deleteChanged=Boolean(deleteTarget&&!sameNativeShoppingEntry(deleteTarget,shortlist?.find(entry=>entry.id===deleteTarget.id)));
  const matches=useMemo(()=>{
    const query=search.trim().toLowerCase();
    return (shortlist??[]).filter(({item})=>!query||[item.name,item.brand,CATEGORY_LABELS[item.category]].some(value=>value.toLowerCase().includes(query)));
  },[shortlist,search]);

  function start(){
    if(actionsDisabled)return;
    const initial={...initialDraft,extraColors:[]};
    setEditor({key:nextEditorKey(),original:null,initial,draft:initial,colour:'',photo:null,open:true,reviewRequired:false});
  }
  function edit(entry:NativeShoppingEntry){if(!actionsDisabled)replaceEditor(entry);}
  function replaceEditor(entry:NativeShoppingEntry){
    if(disabled||!sameNativeShoppingEntry(entry,shortlist?.find(value=>value.id===entry.id)))return;
    const initial={...toDraft(entry.item),extraColors:[...entry.item.extraColors]};
    setEditor({key:nextEditorKey(),original:entry,initial,draft:initial,colour:'',photo:null,open:true,reviewRequired:false});
  }
  function patchEditor(value:Partial<Editor>){setEditor(previous=>previous?.key===editor?.key&&previous?{...previous,...value}:previous);}
  async function save(item:ShoppingItem){
    if(disabled||!editor||editor.reviewRequired)return;
    const original=editor.original;
    await resource.mutate(async(snapshot,current)=>{
      // Mark before sending. A lost response or gate interruption can follow
      // a committed insert; never replay it without reviewing saved items.
      patchEditor({reviewRequired:true});
      if(original&&!sameNativeShoppingEntry(original,snapshot.shortlist.find(entry=>entry.id===original.id)))throw new Error('Shopping item changed.');
      if(!original&&snapshot.shortlistCount>=SHORTLIST_LIMIT)throw new Error('Shortlist full.');
      await saveNativeShopping(accountId,item,original,current);
      if(current())setEditor(null);
      return 'Shopping item saved to your shortlist.';
    });
  }
  async function remove(){
    if(disabled||!deleteTarget||deleteChanged)return;
    const target=deleteTarget;
    await resource.mutate(async(snapshot,current)=>{
      try{
        if(!sameNativeShoppingEntry(target,snapshot.shortlist.find(entry=>entry.id===target.id)))throw new Error('Shopping item changed.');
        await deleteNativeShopping(accountId,target,current);
        return 'Shopping item removed from your shortlist.';
      }finally{if(current())setDeleteTarget(null);}
    });
  }

  return <>
    <Screen eyebrow="Swatchwell Premium" title="Make room for the right piece." subtitle={subtitle}
      refreshing={resource.loading} onRefresh={resource.busy?undefined:()=>void resource.reload()}>
      <View style={shared.card}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Consider it with your wardrobe</Text>
        <Text style={shared.body}>Compare colours and patterns, find similar pieces you own, and explore possible outfits before deciding.</Text>
        <NativeButton label="Check a new piece" disabled={actionsDisabled} onPress={start}/>
      </View>
      {editor&&!editor.open&&<View style={shared.card}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Your draft is kept here.</Text>
        <Text style={shared.body}>Review the saved items below. A previous save may already have succeeded. Return to your draft to continue or discard it.</Text>
        <NativeButton label="Return to draft" disabled={disabled} onPress={()=>patchEditor({reviewRequired:false,open:true})}/>
      </View>}
      {resource.error&&<View style={shared.card}>
        <Text accessibilityRole="alert" style={styles.error}>Your latest wardrobe and shortlist could not be loaded. Checking and editing are paused until a successful refresh.</Text>
        <NativeButton secondary label="Reload wardrobe and shortlist" disabled={resource.busy||resource.loading} onPress={()=>void resource.reload()}/>
      </View>}
      {resource.notice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{resource.notice}</Text>}
      {resource.loading&&!resource.data&&<View style={shared.card}><ActivityIndicator color="#243247"/><Text style={shared.body}>Loading your wardrobe and shortlist…</Text></View>}
      <View style={shared.card}>
        <View style={styles.heading}><Text accessibilityRole="header" style={[shared.cardTitle,styles.flex]}>Your private shortlist</Text><Text style={styles.count}>{count} saved</Text></View>
        <Text style={shared.body}>Saved details are shared with your Swatchwell account on the website. Photo previews stay in the current draft.</Text>
        {count>=SHORTLIST_LIMIT&&<Text style={styles.detail}>You can keep checking new pieces. Remove saved items to make room before saving another.</Text>}
        {count>SHORTLIST_LIMIT&&<Text style={styles.detail}>Showing the {SHORTLIST_LIMIT} most recently updated items out of {count}. Remove an item and refresh to reveal more.</Text>}
        {Boolean(shortlist?.length)&&<TextInput accessibilityLabel="Search saved shopping items" value={search} onChangeText={value=>{setSearch(value);setShown(20);}}
          placeholder="Search name, brand or category" placeholderTextColor="#756B5C" autoCorrect={false} style={styles.input}/>}
        {!resource.loading&&!resource.error&&resource.data&&count===0&&<Text style={shared.body}>Your shortlist is empty. Check a piece and save its details to revisit later.</Text>}
        {Boolean(shortlist?.length)&&matches.length===0&&<Text style={shared.body}>No saved items match your search.</Text>}
      </View>
      {matches.slice(0,shown).map(entry=><View key={entry.id} style={shared.card}>
        <ShoppingSwatches item={entry.item}/>
        <Text accessibilityRole="header" style={styles.name}>{entry.item.name}</Text>
        <Text style={shared.body}>{CATEGORY_LABELS[entry.item.category]} · {PATTERN_LABELS[entry.item.pattern]}{entry.item.brand?' · '+entry.item.brand:''}</Text>
        {entry.item.priceCents!==null&&<Text style={styles.price}>{price(entry.item.priceCents)}</Text>}
        <View style={styles.actions}>
          <NativeButton secondary style={styles.flex} label="Open & check" accessibilityLabel={'Open and check '+entry.item.name} disabled={actionsDisabled} onPress={()=>edit(entry)}/>
          <NativeButton secondary style={styles.flex} label="Remove" accessibilityLabel={'Remove '+entry.item.name+' from shortlist'} disabled={actionsDisabled} onPress={()=>setDeleteTarget(entry)}/>
        </View>
      </View>)}
      {matches.length>shown&&<NativeButton secondary label={'Show more saved items ('+(matches.length-shown)+' remaining)'} onPress={()=>setShown(value=>value+20)}/>}
      <NativeButton secondary label="Open wardrobe" disabled={resource.busy||Boolean(editor)} onPress={()=>router.navigate('/(tabs)/wardrobe')}/>
      <Text style={shared.body}>Pull down to refresh changes made on another device. Checking or shortlisting a piece does not add it to your wardrobe or purchase it.</Text>
    </Screen>
    {editor&&<NativeShoppingEditor key={editor.key} visible={editor.open} original={editor.original} initial={editor.initial} draft={editor.draft}
      colour={editor.colour} photo={editor.photo} snapshot={resource.data} busy={resource.busy} loading={resource.loading} error={resource.error} reviewRequired={editor.reviewRequired}
      onSave={item=>void save(item)} onCancel={()=>{if(!resource.busy)setEditor(null);}} onReload={()=>void resource.reload()}
      onReviewSaved={()=>patchEditor({open:false})} onReplaceWithSaved={replaceEditor}
      onPatch={value=>setEditor(previous=>previous?.key===editor.key?{...previous,draft:{...previous.draft,...value}}:previous)}
      onColourChange={colour=>patchEditor({colour})} onPhotoChange={photo=>patchEditor({photo})}/>}
    <Modal visible={Boolean(deleteTarget)} transparent animationType="none" onRequestClose={()=>{if(!resource.busy)setDeleteTarget(null);}}>
      <View style={styles.overlay}><View style={[shared.card,styles.dialog]} accessibilityViewIsModal>
        <Text accessibilityRole="header" style={shared.cardTitle}>Remove this saved item?</Text>
        <Text style={styles.name}>{deleteTarget?.item.name}</Text>
        <Text style={shared.body}>It will be removed from your shopping shortlist.</Text>
        {(deleteChanged||resource.error)&&<Text accessibilityRole="alert" style={styles.error}>This item changed or could not be verified. Close this message and review the refreshed list before removing it.</Text>}
        <NativeButton label={resource.busy?'Removing…':'Remove from shortlist'} disabled={disabled||deleteChanged} onPress={()=>void remove()}/>
        <NativeButton secondary label="Cancel" disabled={resource.busy} onPress={()=>setDeleteTarget(null)}/>
      </View></View>
    </Modal>
  </>;
}

const styles=StyleSheet.create({
  heading:{flexDirection:'row',alignItems:'center',gap:12,justifyContent:'space-between'},
  flex:{flex:1,minWidth:0},
  count:{fontSize:12,color:'#756B5C',fontVariant:['tabular-nums']},
  name:{fontSize:19,lineHeight:26,color:'#243247',fontWeight:'600'},
  price:{fontSize:15,color:'#243247',fontVariant:['tabular-nums']},
  detail:{fontSize:12,lineHeight:18,color:'#756B5C'},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:10},
  input:{minHeight:48,borderWidth:1,borderColor:'#DED9CE',borderRadius:6,paddingHorizontal:12,paddingVertical:12,color:'#243247',backgroundColor:'#FFFEFA',fontSize:16},
  notice:{fontSize:14,lineHeight:21,color:'#55745D'},
  error:{fontSize:14,lineHeight:21,color:'#9B3C32'},
  overlay:{flex:1,justifyContent:'center',padding:24,backgroundColor:'rgba(19,29,39,.45)'},
  dialog:{width:'100%',maxWidth:480,alignSelf:'center'},
});
