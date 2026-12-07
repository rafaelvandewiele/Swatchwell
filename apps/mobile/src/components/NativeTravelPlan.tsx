import {useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {getTravelMissingCategories,isBaseTop} from '@swatchwell/outfit-engine';
import {PATTERN_LABELS} from '@swatchwell/shared';
import {CATEGORY_LABELS,sortNativeOutfitLayers,type NativeGarment} from '../lib/native-style-data';
import {removedNativeTravelItemIds,type NativeTravelEntry} from '../lib/native-travel-model';
import GarmentPhoto from './GarmentPhoto';
import {ChoiceGroup,NativeButton} from './NativeControls';
import {styles as shared} from './Screen';

const basicEssentials=['Underwear','Socks','Sleepwear','Toiletries','Phone charger','Travel documents'];
const tripTypes={city:'City break',business:'Business',relaxing:'Relaxing',outdoor:'Outdoor'} as const;
type Section='outfits'|'packing'|'essentials';

export interface NativeTravelPlanProps {
  entry:NativeTravelEntry;
  wardrobe:NativeGarment[];
  photos:Record<string,string>;
  disabled:boolean;
  onToggleGarment:(itemId:string)=>void;
  onRemoveGarment:(itemId:string)=>void;
  onAddGarment:(itemId:string)=>void;
  onToggleEssential:(id:string)=>void;
  onRemoveEssential:(id:string)=>void;
  onAddEssential:(name:string)=>Promise<boolean>;
  onRefreshDay:(index:number)=>void;
  onRegenerate:()=>void;
  onDelete:()=>void;
}

function dateLabel(value:string,options:Intl.DateTimeFormatOptions){
  return new Intl.DateTimeFormat('en-GB',options).format(new Date(value+'T12:00:00'));
}

/** Local picker/input state belongs to this trip only. All persisted actions
 * remain in the parent's account- and snapshot-bound mutation handlers. */
export default function NativeTravelPlan(props:NativeTravelPlanProps){
  return <TravelPlanContent key={props.entry.id} {...props}/>;
}

function TravelPlanContent(props:NativeTravelPlanProps){
  const {entry,wardrobe,photos,disabled}=props;
  const plan=entry.plan;
  const [section,setSection]=useState<Section>('outfits');
  const [dayIndex,setDayIndex]=useState(0);
  const [picker,setPicker]=useState(false);
  const [search,setSearch]=useState('');
  const [shownExtras,setShownExtras]=useState(20);
  const [shownPacking,setShownPacking]=useState(20);
  const [shownEssentials,setShownEssentials]=useState(30);
  const [essentialName,setEssentialName]=useState('');
  const [adding,setAdding]=useState(false);
  const [addError,setAddError]=useState('');
  const addScope=useRef<{active:boolean;pending:boolean}|null>(null);
  useEffect(()=>{
    const scope={active:true,pending:false};addScope.current=scope;
    return()=>{scope.active=false;if(addScope.current===scope)addScope.current=null;};
  },[]);
  const locked=disabled||adding;
  const byId=useMemo(()=>new Map(wardrobe.map(garment=>[garment.item.id,garment])),[wardrobe]);
  const missingCategories=useMemo(()=>getTravelMissingCategories(wardrobe.map(garment=>garment.item)),[wardrobe]);
  const packedIds=useMemo(()=>new Set(plan.entries.map(value=>value.itemId)),[plan.entries]);
  const extras=useMemo(()=>new Set(plan.extraItemIds??[]),[plan.extraItemIds]);
  const availableExtras=useMemo(()=>{
    const query=search.trim().toLowerCase();
    return wardrobe.filter(garment=>!packedIds.has(garment.item.id)&&(!query||
      [garment.item.name,garment.brand,CATEGORY_LABELS[garment.item.category]].some(value=>value.toLowerCase().includes(query))));
  },[wardrobe,packedIds,search]);
  const existingEssentials=useMemo(()=>new Set(plan.essentials.map(value=>value.name.trim().toLowerCase())),[plan.essentials]);
  const duplicateEssential=existingEssentials.has(essentialName.trim().toLowerCase());
  const suggestedEssentials=basicEssentials.filter(name=>!existingEssentials.has(name.toLowerCase()));
  const removedIds=removedNativeTravelItemIds(entry);
  const removedCount=removedIds.filter(id=>!byId.has(id)).length;
  const unlinkedCount=removedIds.length-removedCount;
  const selectedIndex=Math.min(dayIndex,Math.max(0,plan.days.length-1));
  const day=plan.days[selectedIndex];
  const dayItems=useMemo(()=>sortNativeOutfitLayers(day?.itemIds.flatMap(id=>{
    const garment=byId.get(id);return garment?[garment.item]:[];
  })??[]),[day,byId]);
  const incomplete=dayItems.length>0&&(!dayItems.some(isBaseTop)||!dayItems.some(item=>item.category==='pants'));
  const packed=plan.entries.filter(value=>value.packed).length+plan.essentials.filter(value=>value.packed).length;
  const total=plan.entries.length+plan.essentials.length;

  async function addEssential(name:string,clearField=false){
    const trimmed=name.trim(),scope=addScope.current;
    if(locked||!scope?.active||scope.pending||!trimmed||trimmed.length>120||existingEssentials.has(trimmed.toLowerCase()))return;
    scope.pending=true;setAdding(true);setAddError('');
    try{
      const confirmed=await props.onAddEssential(trimmed);
      if(!scope.active)return;
      if(confirmed&&clearField)setEssentialName(value=>value.trim()===trimmed?'':value);
      if(!confirmed)setAddError('The essential could not be confirmed. Review the refreshed list before trying again.');
    }catch{
      if(scope.active)setAddError('The essential could not be confirmed. Review the refreshed list before trying again.');
    }finally{scope.pending=false;if(scope.active)setAdding(false);}
  }

  return <>
    <View style={shared.card}>
      <Text style={shared.eyebrow}>YOUR TRAVEL CAPSULE</Text>
      <Text accessibilityRole="header" style={styles.destination}>{plan.input.destination}</Text>
      <Text style={shared.body}>{dateLabel(plan.input.startDate,{day:'numeric',month:'short',year:'numeric'})} – {dateLabel(plan.input.endDate,{day:'numeric',month:'short',year:'numeric'})}</Text>
      <Text style={styles.context}>{plan.days.length} {plan.days.length===1?'day':'days'} · {tripTypes[plan.input.tripType]} · {plan.input.dressCode}</Text>
      {plan.input.activities.length>0&&<Text style={shared.body}>{plan.input.activities.join(' · ')}</Text>}
      {plan.input.weather.trim()&&<Text style={shared.body}>Weather preference: {plan.input.weather}</Text>}
      <Text style={styles.detail}>Activities, dress code and weather are your planning preferences. Weather is not a live forecast.</Text>
      <Text accessibilityLiveRegion="polite" style={styles.packed}>{packed} / {total} packed</Text>
      <View accessibilityRole="progressbar" accessibilityLabel="Packing progress" accessibilityValue={{min:0,max:Math.max(total,1),now:packed,text:packed+' of '+total+' items packed'}} style={styles.progress}>
        <View style={[styles.progressFill,{width:total?`${packed/total*100}%`:'0%'}]}/>
      </View>
      {total===0&&<Text style={shared.body}>Add wardrobe pieces or essentials to start your packing list.</Text>}
    </View>
    {(removedCount>0||unlinkedCount>0)&&<View style={shared.card}>
      {removedCount>0&&<>
        <Text accessibilityRole="alert" style={styles.notice}>{removedCount} {removedCount===1?'saved piece is':'saved pieces are'} no longer in your wardrobe. They are left out of the packing list shown here.</Text>
        <Text style={shared.body}>Some daily outfits may be incomplete. Refresh a day or regenerate the outfits to use your current wardrobe.</Text>
      </>}
      {unlinkedCount>0&&<Text style={shared.body}>{unlinkedCount} {unlinkedCount===1?'owned piece from the saved checklist is':'owned pieces from the saved checklist are'} not linked to an outfit or an extra. You can add {unlinkedCount===1?'it':'them'} again under Packing.</Text>}
    </View>}
    {wardrobe.length>0&&missingCategories.length>0&&<View style={shared.card}>
      <Text accessibilityRole="header" style={shared.cardTitle}>Your wardrobe for this trip</Text>
      <Text style={shared.body}>Some categories used for outfit suggestions are missing: {missingCategories.join(', ')}.</Text>
      <Text style={shared.body}>You can still build a packing list from the available pieces. Not every outfit needs every category.</Text>
    </View>}
    <ChoiceGroup label="Trip details" options={[{value:'outfits',label:'Outfits'},{value:'packing',label:'Packing'},{value:'essentials',label:'Essentials'}]}
      value={section} onChange={setSection}/>

    {section==='outfits'&&<>
      <View style={shared.card}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Outfits by day</Text>
        <View style={styles.days}>{plan.days.map((value,index)=><Pressable key={value.date} accessibilityRole="button"
          accessibilityLabel={'View outfit for '+dateLabel(value.date,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}
          accessibilityState={{selected:index===selectedIndex}} onPress={()=>setDayIndex(index)}
          style={({pressed})=>[styles.day,index===selectedIndex&&styles.selected,pressed&&styles.muted]}>
          <Text style={[styles.dayWeek,index===selectedIndex&&styles.selectedText]}>{dateLabel(value.date,{weekday:'short'})}</Text>
          <Text style={[styles.dayDate,index===selectedIndex&&styles.selectedText]}>{dateLabel(value.date,{day:'numeric',month:'short'})}</Text>
        </Pressable>)}</View>
      </View>
      {day&&<View style={shared.card}>
        <Text style={shared.eyebrow}>{dateLabel(day.date,{weekday:'long',day:'numeric',month:'long'})}</Text>
        <Text accessibilityRole="header" style={shared.cardTitle}>{day.activity}</Text>
        {dayItems.length===0?<Text style={shared.body}>No outfit is currently assigned to this day. Refresh it to look for an available combination.</Text>:
          dayItems.map(item=><View key={item.id} style={styles.garment}>
            <GarmentPhoto url={photos[item.id]} label={CATEGORY_LABELS[item.category]} color={item.color}/>
            <View style={styles.flex}><Text style={styles.category}>{CATEGORY_LABELS[item.category]}</Text><Text style={styles.name}>{item.name}</Text>
              {item.pattern&&<Text style={styles.detail}>{PATTERN_LABELS[item.pattern]}</Text>}</View>
          </View>)}
        {incomplete&&<Text style={styles.notice}>This saved outfit is missing a top or trousers. Refresh the day to look for a complete combination.</Text>}
        <NativeButton secondary label="Refresh this day" accessibilityLabel={'Refresh outfit for '+dateLabel(day.date,{weekday:'long',day:'numeric',month:'long'})}
          disabled={locked||wardrobe.length===0} onPress={()=>props.onRefreshDay(selectedIndex)}/>
      </View>}
      <Text style={shared.body}>Travel suggestions reuse pieces to keep your packing list compact. Regenerating replaces daily outfits and keeps packed flags for pieces still included, plus your extra pieces and essentials.</Text>
      <NativeButton secondary label="Regenerate outfits" disabled={locked||wardrobe.length===0} onPress={props.onRegenerate}/>
    </>}

    {section==='packing'&&<>
      <View style={shared.card}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Pieces to pack</Text>
        <Text style={shared.body}>{plan.entries.filter(value=>value.packed).length} of {plan.entries.length} wardrobe pieces packed. Removing a piece also removes it from all trip outfits.</Text>
        {plan.entries.length===0&&<Text style={shared.body}>Your packing list has no wardrobe pieces yet.</Text>}
      </View>
      {plan.entries.slice(0,shownPacking).map(value=>{
        const garment=byId.get(value.itemId);if(!garment)return null;
        const {item}=garment;
        return <View key={item.id} style={shared.card}>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={'Packed: '+item.name} accessibilityState={{checked:value.packed,disabled:locked}}
            disabled={locked} onPress={()=>props.onToggleGarment(item.id)} style={({pressed})=>[styles.packToggle,(pressed||locked)&&styles.muted]}>
            <Text accessible={false} style={[styles.check,value.packed&&styles.checked]}>{value.packed?'✓':'○'}</Text>
            <GarmentPhoto url={photos[item.id]} label={CATEGORY_LABELS[item.category]} color={item.color}/>
            <View style={styles.flex}><Text style={styles.name}>{item.name}</Text><Text style={styles.detail}>{CATEGORY_LABELS[item.category]}</Text>
              {extras.has(item.id)&&<Text style={styles.extra}>EXTRA PIECE</Text>}</View>
          </Pressable>
          <NativeButton secondary label="Remove from trip" accessibilityLabel={'Remove '+item.name+' from packing and all trip outfits'}
            disabled={locked} onPress={()=>props.onRemoveGarment(item.id)}/>
        </View>;
      })}
      {plan.entries.length>shownPacking&&<NativeButton secondary label={'Show more packing items ('+(plan.entries.length-shownPacking)+' remaining)'} onPress={()=>setShownPacking(value=>value+20)}/>}
      <View style={shared.card}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Pack an extra piece</Text>
        <Text style={shared.body}>Choose another piece from your wardrobe. It joins the packing list without changing a day's outfit.</Text>
        <NativeButton secondary label={picker?'Hide wardrobe choices':'Choose from wardrobe'} disabled={locked} onPress={()=>setPicker(value=>!value)}/>
        {picker&&<>
          <TextInput accessibilityLabel="Search wardrobe pieces to pack" value={search} onChangeText={value=>{setSearch(value);setShownExtras(20);}}
            placeholder="Search name, brand or category" placeholderTextColor="#756B5C" editable={!locked} autoCorrect={false} style={styles.input}/>
          {availableExtras.slice(0,shownExtras).map(garment=><View key={garment.item.id} style={styles.extraChoice}>
            <View style={styles.garment}><GarmentPhoto url={photos[garment.item.id]} label={CATEGORY_LABELS[garment.item.category]} color={garment.item.color}/>
              <View style={styles.flex}><Text style={styles.name}>{garment.item.name}</Text><Text style={styles.detail}>{CATEGORY_LABELS[garment.item.category]}{garment.brand?' · '+garment.brand:''}</Text></View></View>
            <NativeButton secondary label="Add to packing list" accessibilityLabel={'Add '+garment.item.name+' as an extra piece'} disabled={locked} onPress={()=>props.onAddGarment(garment.item.id)}/>
          </View>)}
          {availableExtras.length===0&&<Text style={shared.body}>{wardrobe.length===0?'Add clothes to your wardrobe to choose extra pieces.':search.trim()?'No available pieces match your search.':'Every wardrobe piece is already on this packing list.'}</Text>}
          {availableExtras.length>shownExtras&&<NativeButton secondary label={'Show more wardrobe pieces ('+(availableExtras.length-shownExtras)+' remaining)'} onPress={()=>setShownExtras(value=>value+20)}/>}
        </>}
      </View>
    </>}

    {section==='essentials'&&<>
      <View style={shared.card}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Travel essentials</Text>
        <Text style={shared.body}>{plan.essentials.filter(value=>value.packed).length} of {plan.essentials.length} essentials packed.</Text>
        {plan.essentials.length===0&&<Text style={shared.body}>Add your travel essentials below, then mark each one as packed.</Text>}
      </View>
      {plan.essentials.slice(0,shownEssentials).map(essential=><View key={essential.id} style={shared.card}>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={'Packed: '+essential.name} accessibilityState={{checked:essential.packed,disabled:locked}}
          disabled={locked} onPress={()=>props.onToggleEssential(essential.id)} style={({pressed})=>[styles.essentialToggle,(pressed||locked)&&styles.muted]}>
          <Text accessible={false} style={[styles.check,essential.packed&&styles.checked]}>{essential.packed?'✓':'○'}</Text>
          <Text style={[styles.name,styles.flex]}>{essential.name}</Text>
        </Pressable>
        <NativeButton secondary label="Remove essential" accessibilityLabel={'Remove essential '+essential.name} disabled={locked} onPress={()=>props.onRemoveEssential(essential.id)}/>
      </View>)}
      {plan.essentials.length>shownEssentials&&<NativeButton secondary label={'Show more essentials ('+(plan.essentials.length-shownEssentials)+' remaining)'} onPress={()=>setShownEssentials(value=>value+30)}/>}
      {suggestedEssentials.length>0&&<View style={shared.card}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Common essentials</Text>
        <Text style={shared.body}>Add the ones you need. They count toward your packing progress once added.</Text>
        {suggestedEssentials.map(name=><NativeButton key={name} secondary label={'Add '+name.toLowerCase()} accessibilityLabel={'Add essential '+name}
          disabled={locked} onPress={()=>void addEssential(name)}/>)}
      </View>}
      <View style={shared.card}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Add an essential</Text>
        <TextInput accessibilityLabel="New essential name" value={essentialName} onChangeText={value=>{setEssentialName(value);setAddError('');}}
          maxLength={120} editable={!locked} placeholder="e.g. Camera charger" placeholderTextColor="#756B5C" style={styles.input}
          returnKeyType="done" onSubmitEditing={()=>void addEssential(essentialName,true)}/>
        {duplicateEssential&&<Text accessibilityRole="alert" style={styles.notice}>This essential is already on your list.</Text>}
        {addError&&<Text accessibilityRole="alert" style={styles.notice}>{addError}</Text>}
        <NativeButton label={adding?'Adding essential…':'Add essential'} disabled={locked||!essentialName.trim()||duplicateEssential} onPress={()=>void addEssential(essentialName,true)}/>
      </View>
    </>}
    <NativeButton secondary label="Delete trip" accessibilityLabel={'Delete trip to '+plan.input.destination} disabled={locked} onPress={props.onDelete}/>
  </>;
}

const styles=StyleSheet.create({
  flex:{flex:1,minWidth:0,gap:5},
  destination:{fontSize:26,lineHeight:34,color:'#243247',fontWeight:'500'},
  context:{fontSize:14,lineHeight:21,color:'#243247',fontWeight:'500'},
  packed:{fontSize:20,color:'#243247',fontWeight:'500',fontVariant:['tabular-nums']},
  progress:{height:6,borderRadius:3,overflow:'hidden',backgroundColor:'#E5E1D8'},
  progressFill:{height:'100%',backgroundColor:'#55745D',borderRadius:3},
  detail:{fontSize:12,lineHeight:18,color:'#756B5C'},
  notice:{fontSize:14,lineHeight:21,color:'#9B3C32'},
  days:{flexDirection:'row',flexWrap:'wrap',gap:7},
  day:{minWidth:62,minHeight:56,alignItems:'center',justifyContent:'center',paddingHorizontal:10,paddingVertical:9,gap:4,borderRadius:6,borderWidth:1,borderColor:'#DED9CE',backgroundColor:'#FFFEFA'},
  dayWeek:{fontSize:11,color:'#756B5C'},
  dayDate:{fontSize:14,color:'#243247',fontWeight:'500'},
  selected:{backgroundColor:'#243247',borderColor:'#243247'},
  selectedText:{color:'#FFFFFF'},
  garment:{flexDirection:'row',gap:12,alignItems:'center'},
  name:{fontSize:15,lineHeight:21,color:'#243247',fontWeight:'500'},
  category:{fontSize:11,lineHeight:16,color:'#756B5C',fontWeight:'500'},
  packToggle:{minHeight:86,flexDirection:'row',alignItems:'center',gap:10},
  essentialToggle:{minHeight:48,flexDirection:'row',alignItems:'center',gap:12},
  check:{fontSize:23,color:'#756B5C',width:24,textAlign:'center'},
  checked:{color:'#55745D'},
  extra:{fontSize:10,fontWeight:'600',letterSpacing:.7,color:'#756B5C'},
  extraChoice:{gap:10,borderTopWidth:1,borderColor:'#ECE9E1',paddingTop:14},
  input:{minHeight:48,borderWidth:1,borderColor:'#DED9CE',borderRadius:6,paddingHorizontal:12,paddingVertical:12,color:'#243247',backgroundColor:'#FFFEFA',fontSize:16},
  muted:{opacity:.55},
});
