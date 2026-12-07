import {useCallback,useMemo,useState} from 'react';
import {ActivityIndicator,Alert,Pressable,StyleSheet,Text,View} from 'react-native';
import {useRouter} from 'expo-router';
import {assignOutfitToDay,generateOutfits,generateWeeklyOutfits,getOutfitForDay,getWeekStartKey,isBaseTop,isCompleteLayeredOutfit,parseLocalDate,prepareStyleGeneration,regenerateDayOutfit,resolveProfile,toLocalDateKey,PLANNER_OCCASIONS,PLANNER_WEATHER,type PlannedDay} from '@swatchwell/outfit-engine';
import NativePremiumGate from '../../components/NativePremiumGate';
import Screen,{styles as shared} from '../../components/Screen';
import GarmentPhoto from '../../components/GarmentPhoto';
import {ChoiceGroup,NativeButton} from '../../components/NativeControls';
import {CATEGORY_LABELS,sortNativeOutfitLayers} from '../../lib/native-style-data';
import {loadNativeWeek,saveNativeWear,saveNativeWeek} from '../../lib/native-week-store';
import {preserveLockedDays,recentWeeklyHistory,type RepeatWeeks} from '../../lib/native-week-model';
import {secureWearEntryId} from '../../lib/native-uuid';
import {useNativePremiumResource} from '../../lib/use-native-premium-resource';

const subtitle='Seven days of considered outfits, selected from the pieces you already own.';
const tables=['user_style_data','user_style_profiles','user_weekly_plans','user_garment_statuses','user_outfit_wear_events','user_garment_wear_events'];
function formatDate(date:string,options:Intl.DateTimeFormatOptions){return new Intl.DateTimeFormat('en-GB',options).format(parseLocalDate(date));}
function weekLabel(week:string){
  const end=parseLocalDate(week);end.setDate(end.getDate()+6);
  return formatDate(week,{day:'numeric',month:'short'})+' – '+new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'}).format(end);
}
export default function WeeklyPlannerScreen(){
  return <NativePremiumGate feature="Weekly planner" description={subtitle}>{accountId=><PlannerContent key={accountId} accountId={accountId}/>}</NativePremiumGate>;
}
function PlannerContent({accountId}:{accountId:string}){
  const router=useRouter();
  const [week,setWeek]=useState(()=>getWeekStartKey(new Date()));
  const [selectedDay,setSelectedDay]=useState(0);
  const [profileSelection,setProfileSelection]=useState<string>('default');
  const [expanded,setExpanded]=useState(false);
  const [picker,setPicker]=useState(false);
  const [localNotice,setLocalNotice]=useState('');
  const loader=useCallback((current:()=>boolean)=>loadNativeWeek(accountId,week,current),[accountId,week]);
  const resource=useNativePremiumResource(accountId,week,loader,tables);
  const snapshot=resource.data;
  const plan=snapshot?.week;
  const day=plan?.days[selectedDay];
  const disabled=!snapshot||resource.loading||resource.busy||resource.error;
  const dayLocked=Boolean(day?.wornAt);
  const allItems=useMemo(()=>snapshot?.style.wardrobe.map(garment=>garment.item)??[],[snapshot]);
  const available=useMemo(()=>allItems.filter(item=>!snapshot?.unavailable.has(item.id)),[allItems,snapshot]);
  const profiles=snapshot?.profiles??[];
  const profile=resolveProfile(profiles,profileSelection==='default'?null:profileSelection);
  const profileMissing=profileSelection!=='default'&&profileSelection!==''&&!profile;
  const prepared=useMemo(()=>prepareStyleGeneration(available,profile),[available,profile]);
  const hasComplete=prepared.wardrobe.some(isBaseTop)&&['sweater','pants','shoes'].every(category=>prepared.wardrobe.some(item=>item.category===category));
  const options=useMemo(()=>{
    if(!picker||profileMissing||!snapshot||!hasComplete)return [];
    return generateOutfits(prepared.wardrobe,{limit:30,requireCompleteLayers:true,...prepared.options,...(snapshot.style.analysis?{season:snapshot.style.analysis.season}:{})});
  },[picker,profileMissing,snapshot,hasComplete,prepared]);
  const items=day?sortNativeOutfitLayers(getOutfitForDay(day,allItems)):[];
  const validItems=Boolean(day?.itemIds?.length&&items.length===day.itemIds.length&&isCompleteLayeredOutfit(items));
  const unavailableItems=items.filter(item=>snapshot?.unavailable.has(item.id));
  const assigned=plan?.days.filter(value=>value.itemIds?.length).length??0;
  const today=toLocalDateKey(new Date());

  function select(index:number){setSelectedDay(index);setPicker(false);setExpanded(false);setLocalNotice('');}
  function moveWeek(offset:number){
    if(resource.busy)return;
    const date=parseLocalDate(week);date.setDate(date.getDate()+offset*7);
    setWeek(getWeekStartKey(date));select(0);
  }
  function changeWeekToCurrent(){
    if(resource.busy)return;
    setWeek(getWeekStartKey(new Date()));select(0);
  }
  async function edit(build:(days:PlannedDay[])=>PlannedDay[],message='',repeat?:RepeatWeeks){
    if(disabled)return;
    setLocalNotice('');
    await resource.mutate(async(currentSnapshot,current)=>{
      const next=build(currentSnapshot.week.days);
      await saveNativeWeek(accountId,currentSnapshot.week,next,repeat??currentSnapshot.week.repeatWeeks,current);
      return message;
    });
  }
  async function generate(){
    if(disabled||!hasComplete||profileMissing)return;
    setLocalNotice('');setPicker(false);
    await resource.mutate(async(currentSnapshot,current)=>{
      const result=generateWeeklyOutfits(available,currentSnapshot.style.analysis?.season,currentSnapshot.week.days,
        recentWeeklyHistory(week,currentSnapshot.week.repeatWeeks,currentSnapshot.history),profile);
      const next=preserveLockedDays(currentSnapshot.week.days,result.days);
      await saveNativeWeek(accountId,currentSnapshot.week,next,currentSnapshot.week.repeatWeeks,current);
      const count=next.filter(value=>value.itemIds?.length).length;
      return count===7?'Your week is saved.':count+' of 7 days assigned. Add more distinct clothing combinations to fill the remaining days.';
    });
  }
  async function regenerate(){
    if(disabled||!day||day.pinned||day.wornAt||!hasComplete||profileMissing)return;
    setLocalNotice('');setPicker(false);
    await resource.mutate(async(currentSnapshot,current)=>{
      const result=regenerateDayOutfit(available,currentSnapshot.style.analysis?.season,currentSnapshot.week.days,selectedDay,
        recentWeeklyHistory(week,currentSnapshot.week.repeatWeeks,currentSnapshot.history),profile);
      if(result.repeatConflict)return 'No different complete outfit is available. Your existing plan was kept.';
      const next=preserveLockedDays(currentSnapshot.week.days,result.days);
      await saveNativeWeek(accountId,currentSnapshot.week,next,currentSnapshot.week.repeatWeeks,current);
      return 'Outfit refreshed and saved.';
    });
  }
  function patchDay(patch:Partial<Pick<PlannedDay,'occasion'|'weather'|'pinned'>>){
    if(!day||day.wornAt)return;
    const changedContext=patch.occasion!==undefined||patch.weather!==undefined;
    void edit(days=>{
      let next=days.map((value,index)=>index===selectedDay?{...value,...patch}:value);
      if(changedContext&&!day.pinned&&day.itemIds?.length&&hasComplete&&!profileMissing&&snapshot){
        next=regenerateDayOutfit(available,snapshot.style.analysis?.season,next,selectedDay,recentWeeklyHistory(week,snapshot.week.repeatWeeks,snapshot.history),profile).days;
      }
      return next;
    },'Day preferences saved.');
  }
  function assign(itemIds:string[]){
    if(!day||day.wornAt||disabled)return;
    setPicker(false);
    void edit(days=>assignOutfitToDay(days,selectedDay,itemIds),'Outfit saved.');
  }
  function clearDay(){
    if(!day||day.wornAt||disabled)return;
    const date=day.date;
    Alert.alert('Clear this day?','Only the selected day will be cleared. Your wardrobe is unchanged.',[
      {text:'Cancel',style:'cancel'},
      {text:'Clear day',style:'destructive',onPress:()=>{void edit(days=>days.map(value=>value.date===date?{...value,itemIds:null,pinned:false}:value),'Day cleared.');}},
    ]);
  }
  async function toggleWear(){
    if(disabled||!snapshot||!day||!snapshot.week.stamp||snapshot.wearRevision===null)return;
    if(!day.wornAt&&(!validItems||day.date>today))return;
    setLocalNotice('');
    const wornOn=day.date;
    if(day.wornAt){
      await resource.mutate(async(currentSnapshot,current)=>{
        const result=await saveNativeWear(accountId,currentSnapshot,{action:'planner_undo',wornOn},current);
        return result.legacyPreserved?'Wear undone. Older records of unknown origin were preserved.':'Wear record undone.';
      });
      return;
    }
    let entryId:string;
    try{entryId=secureWearEntryId();}
    catch{setLocalNotice('Secure wear logging is unavailable in this device build. Use your existing Swatchwell account on the website for this action.');return;}
    await resource.mutate(async(currentSnapshot,current)=>{
      await saveNativeWear(accountId,currentSnapshot,{action:'planner_mark',entryId,itemIds:day.itemIds!,name:items.map(item=>item.name).join(' + ').slice(0,2000),wornOn},current);
      return 'Outfit marked as worn.';
    });
  }

  return <Screen eyebrow="Swatchwell Premium" title="A week, well dressed." subtitle={subtitle}
    onRefresh={resource.busy?undefined:()=>{setLocalNotice('');void resource.reload();}} refreshing={resource.loading}>
    <View style={[shared.card,styles.toolbar]}>
      <View style={styles.weekHeader}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous week" disabled={resource.busy} style={styles.arrowButton} onPress={()=>moveWeek(-1)}><View style={[styles.arrow,styles.left]}/></Pressable>
        <View style={styles.weekTitle}><Text style={styles.weekLabel}>{weekLabel(week)}</Text><Text style={styles.small}>{resource.loading?'Loading your week…':resource.busy?'Saving changes…':resource.error?'Latest plan unavailable':plan?.stamp?'Synced to your account':'Not saved yet'}</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Next week" disabled={resource.busy} style={styles.arrowButton} onPress={()=>moveWeek(1)}><View style={styles.arrow}/></Pressable>
      </View>
      <NativeButton label="This week" secondary disabled={resource.busy} onPress={changeWeekToCurrent}/>
      {plan&&<>
        <View style={styles.sectionHeading}><Text style={shared.cardTitle}>{assigned} / 7 days</Text><Text style={styles.small}>PLANNED</Text></View>
        <View style={styles.progress}><View style={[styles.progressFill,{width:`${assigned/7*100}%`}]}/></View>
        <ChoiceGroup label="Avoid recent repeats" value={String(plan.repeatWeeks)} options={[{value:'0',label:'Off'},{value:'2',label:'2 weeks'},{value:'4',label:'4 weeks'}]} disabled={disabled}
          onChange={value=>void edit(days=>days,'Repeat preference saved.',Number(value) as RepeatWeeks)}/>
        {(profiles.length>0||profileMissing)&&<ChoiceGroup label="Style preferences" value={profileSelection} options={[{value:'default',label:'Saved default'},{value:'',label:'No profile'},...profiles.map(value=>({value:value.id,label:value.name}))]}
          onChange={value=>{setProfileSelection(value);setPicker(false);}} disabled={disabled}/>}
        {profileMissing&&<Text accessibilityRole="alert" style={styles.error}>The selected style profile is unavailable. Choose the saved default or no profile.</Text>}
        <NativeButton secondary label="Manage style profiles" disabled={resource.busy} onPress={()=>router.navigate('/(tabs)/style-profiles')}/>
        <NativeButton label={resource.busy?'Updating your week…':'Generate my week'} disabled={disabled||!hasComplete||profileMissing} onPress={()=>void generate()}/>
      </>}
    </View>
    {resource.error&&<View style={shared.card}><Text accessibilityRole="alert" style={styles.error}>The latest plan could not be loaded. Editing is disabled until a successful refresh. Your existing plan has not been overwritten.</Text><NativeButton secondary label="Reload week" disabled={resource.busy||resource.loading} onPress={()=>void resource.reload()}/></View>}
    {(resource.notice||localNotice)&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{localNotice||resource.notice}</Text>}
    {resource.loading&&!snapshot&&<View style={shared.card}><ActivityIndicator color="#243247"/><Text style={shared.body}>Reading your account wardrobe and weekly plan…</Text></View>}
    {snapshot&&!hasComplete&&<View style={shared.card}><Text style={shared.cardTitle}>Your wardrobe comes first.</Text><Text style={shared.body}>Complete outfits require a shirt, T-shirt or polo, a sweater, trousers and shoes. Pieces in laundry, repair or marked unavailable are excluded, as are your saved profile exclusions.</Text><NativeButton secondary label="Open wardrobe" onPress={()=>router.navigate('/(tabs)/wardrobe')}/></View>}
    {plan&&day&&<>
      <View style={styles.dayStrip}>
        {plan.days.map((value,index)=><Pressable key={value.date} accessibilityRole="button" accessibilityLabel={formatDate(value.date,{weekday:'long',day:'numeric',month:'long'})+(value.wornAt?', worn':value.itemIds?.length?', planned':', empty')} accessibilityState={{selected:index===selectedDay}} onPress={()=>select(index)} style={[styles.dayTab,index===selectedDay&&styles.daySelected]}>
          <Text style={[styles.dayName,index===selectedDay&&styles.daySelectedText]}>{formatDate(value.date,{weekday:'short'})}</Text>
          <Text style={[styles.dayNumber,index===selectedDay&&styles.daySelectedText]}>{parseLocalDate(value.date).getDate()}</Text>
          <View style={[styles.dot,value.itemIds?.length?styles.dotAssigned:null,value.wornAt?styles.dotWorn:null,index===selectedDay&&value.itemIds?.length?styles.dotWhite:null]}/>
        </Pressable>)}
      </View>
      <View style={[shared.card,styles.dayCard]}>
        <View style={styles.sectionHeading}>
          <View style={styles.dayHeading}><Text style={styles.small}>{formatDate(day.date,{day:'numeric',month:'long'})}</Text><Text style={styles.dayTitle}>{formatDate(day.date,{weekday:'long'})}</Text></View>
          {(day.wornAt||day.pinned)&&<Text style={styles.status}>{day.wornAt?'Worn':'Pinned'}</Text>}
        </View>
        {validItems?<>
          {items.map(item=><View key={item.id} style={styles.garment}>
            <GarmentPhoto url={snapshot?.photos[item.id]} label={CATEGORY_LABELS[item.category]} color={item.color}/>
            <View style={styles.garmentInfo}><Text style={styles.small}>{CATEGORY_LABELS[item.category]}</Text><Text style={styles.garmentName}>{item.name}</Text>{snapshot?.unavailable.has(item.id)&&<Text style={styles.error}>Unavailable</Text>}</View>
          </View>)}
          {unavailableItems.length>0&&<Text style={shared.body}>This saved outfit contains unavailable pieces. They remain visible; newly generated outfits exclude them.</Text>}
        </>:<View style={styles.empty}>
          <Text style={shared.body}>{day.wornAt?'Historical wear record preserved. Some original garments are no longer in your wardrobe.':day.itemIds?.length?'This saved outfit is incomplete or contains removed garments. Refresh or clear the day to change it.':'No outfit assigned. Generate your week or refresh this day.'}</Text>
        </View>}
        <View style={styles.buttonRow}>
          {!dayLocked&&<NativeButton style={styles.flex} secondary label={day.pinned?'Unpin outfit':'Pin outfit'} disabled={disabled||(!day.pinned&&!validItems)} onPress={()=>patchDay({pinned:!day.pinned})}/>}
          <NativeButton style={styles.flex} secondary label={day.wornAt?'Undo worn':'Mark as worn'} disabled={disabled||!plan.stamp||snapshot?.wearRevision===null||(!day.wornAt&&(!validItems||day.date>today))} onPress={()=>void toggleWear()}/>
        </View>
        {snapshot?.wearRevision===null&&<Text style={shared.body}>Wear logging is unavailable in this session. Reload the plan to try again.</Text>}
        {!dayLocked&&<>
          <NativeButton label="Refresh this day" disabled={disabled||day.pinned||!hasComplete||profileMissing} onPress={()=>void regenerate()}/>
          <NativeButton secondary label={expanded?'Hide day preferences':'Day preferences'} disabled={disabled} onPress={()=>setExpanded(value=>!value)}/>
          {expanded&&<>
            <ChoiceGroup label="Occasion" value={day.occasion} options={PLANNER_OCCASIONS.map(value=>({value,label:value}))} disabled={disabled} onChange={value=>patchDay({occasion:value})}/>
            <ChoiceGroup label="Temperature preference" value={day.weather} options={PLANNER_WEATHER.map(value=>({value,label:value}))} disabled={disabled} onChange={value=>patchDay({weather:value})}/>
            <Text style={shared.body}>Temperature is a manual styling preference, not a live forecast.</Text>
          </>}
          <NativeButton secondary label={picker?'Hide outfit choices':'Choose an outfit'} disabled={disabled||!hasComplete||profileMissing} onPress={()=>setPicker(value=>!value)}/>
          {picker&&<View style={styles.options}>
            {options.length===0?<Text style={shared.body}>No complete outfits are available.</Text>:options.map((outfit,index)=><Pressable key={outfit.id} accessibilityRole="button" disabled={disabled} onPress={()=>assign(outfit.items.map(item=>item.id))} style={({pressed})=>[styles.option,pressed&&styles.pressed]}>
              <View style={styles.optionTitle}><Text style={styles.garmentName}>Outfit {index+1}</Text><Text style={styles.small}>{outfit.score}/100</Text></View>
              <View style={styles.optionSwatches}>{sortNativeOutfitLayers(outfit.items).map(item=><View key={item.id} style={[styles.swatch,{backgroundColor:item.color}]}/>)}</View>
              <Text style={shared.body}>{sortNativeOutfitLayers(outfit.items).map(item=>item.name).join(' · ')}</Text>
            </Pressable>)}
          </View>}
          <NativeButton secondary label="Clear day" disabled={disabled||!day.itemIds?.length} onPress={clearDay}/>
        </>}
      </View>
      <Text style={shared.body}>Pinned looks and confirmed wear records stay in place when you generate your week. Your plan is stored in your Swatchwell account and synchronized with the website.</Text>
    </>}
  </Screen>;
}
const styles=StyleSheet.create({
  toolbar:{gap:14},
  weekHeader:{flexDirection:'row',alignItems:'center',gap:10},
  weekTitle:{flex:1,minWidth:0,gap:5,alignItems:'center'},
  weekLabel:{fontSize:16,fontWeight:'600',color:'#243247',textAlign:'center'},
  small:{fontSize:11,color:'#756B5C',fontWeight:'500'},
  arrowButton:{width:44,height:44,borderWidth:1,borderColor:'#DED9CE',borderRadius:6,alignItems:'center',justifyContent:'center'},
  arrow:{width:9,height:9,borderTopWidth:1.5,borderRightWidth:1.5,borderColor:'#243247',transform:[{rotate:'45deg'}]},
  left:{transform:[{rotate:'225deg'}]},
  sectionHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
  progress:{height:5,borderRadius:3,backgroundColor:'#E5E1D8',overflow:'hidden'},
  progressFill:{height:'100%',backgroundColor:'#243247',borderRadius:3},
  dayStrip:{flexDirection:'row',gap:4},
  dayTab:{flex:1,minWidth:0,alignItems:'center',paddingVertical:11,paddingHorizontal:2,gap:5,borderRadius:6,borderWidth:1,borderColor:'#E5E1D8',backgroundColor:'#FFFEFA'},
  daySelected:{backgroundColor:'#243247',borderColor:'#243247'},
  dayName:{fontSize:10,fontWeight:'500',color:'#696B64'},
  dayNumber:{fontSize:16,fontWeight:'600',color:'#243247',fontVariant:['tabular-nums']},
  daySelectedText:{color:'#FFFFFF'},
  dot:{width:5,height:5,borderRadius:3,backgroundColor:'#D8D2C7'},
  dotAssigned:{backgroundColor:'#8F816B'},
  dotWorn:{backgroundColor:'#55745D'},
  dotWhite:{backgroundColor:'#FFFEFA'},
  dayCard:{gap:13},
  dayHeading:{flex:1,gap:4},
  dayTitle:{fontSize:23,fontWeight:'500',color:'#243247'},
  status:{fontSize:11,fontWeight:'600',color:'#47634D',backgroundColor:'#E9EEE6',paddingHorizontal:10,paddingVertical:6,borderRadius:4},
  garment:{flexDirection:'row',gap:12,alignItems:'center'},
  garmentInfo:{flex:1,minWidth:0,gap:5},
  garmentName:{fontSize:14,fontWeight:'500',color:'#243247'},
  buttonRow:{flexDirection:'row',gap:7},
  flex:{flex:1},
  empty:{padding:14,borderRadius:6,backgroundColor:'#F1EEE7'},
  options:{gap:8},
  option:{padding:12,borderWidth:1,borderColor:'#E5E1D8',borderRadius:6,gap:7},
  pressed:{backgroundColor:'#EEE9DF'},
  optionTitle:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  optionSwatches:{flexDirection:'row',gap:5},
  swatch:{height:21,flex:1,borderWidth:1,borderColor:'#DED9CE',borderRadius:3},
  error:{fontSize:13,lineHeight:19,color:'#A33B35'},
  notice:{fontSize:14,lineHeight:21,color:'#425D72'},
});
