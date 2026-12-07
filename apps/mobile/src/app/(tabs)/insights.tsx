import {useCallback,useMemo,useState} from 'react';
import {ActivityIndicator,StyleSheet,Text,View} from 'react-native';
import {useRouter} from 'expo-router';
import {buildGarmentInsights,getCategoryDistribution,getColourDistribution,buildOutfitUsage,type GarmentInsight} from '@swatchwell/outfit-engine';
import NativePremiumGate from '../../components/NativePremiumGate';
import Screen,{styles as shared} from '../../components/Screen';
import {ChoiceGroup,NativeButton} from '../../components/NativeControls';
import GarmentPhoto from '../../components/GarmentPhoto';
import {useNativePremiumResource} from '../../lib/use-native-premium-resource';
import {loadNativeInsights} from '../../lib/native-insights-store';

const description='Understand what you wear, rediscover your collection and make considered choices.';
const tables=['user_style_data','user_garment_wear_events','user_outfit_wear_events'];
export default function InsightsScreen(){
  return <NativePremiumGate feature="Wardrobe insights" description={description}>{accountId=><InsightsContent key={accountId} accountId={accountId}/>}</NativePremiumGate>;
}
function InsightsContent({accountId}:{accountId:string}){
  const router=useRouter();
  const loader=useCallback((current:()=>boolean)=>loadNativeInsights(accountId,current),[accountId]);
  const resource=useNativePremiumResource(accountId,'insights',loader,tables);
  const snapshot=resource.data;
  const [sort,setSort]=useState<'most'|'least'|'cost'>('most');
  const [showAll,setShowAll]=useState(false);
  const wardrobe=useMemo(()=>snapshot?.style.wardrobe.map(value=>({...value.item,category:value.categoryLabel,purchasePrice:value.purchasePrice}))??[],[snapshot]);
  const insights=useMemo(()=>buildGarmentInsights(wardrobe,snapshot?.events??[]),[wardrobe,snapshot]);
  const categories=useMemo(()=>getCategoryDistribution(wardrobe),[wardrobe]);
  const colours=useMemo(()=>getColourDistribution(wardrobe),[wardrobe]);
  const outfitDays=useMemo(()=>buildOutfitUsage(snapshot?.events??[]),[snapshot]);
  const ranked=useMemo(()=>{
    if(sort==='cost')return insights.filter(value=>value.costPerWear!==null).sort((a,b)=>a.costPerWear!-b.costPerWear!||a.item.name.localeCompare(b.item.name));
    return [...insights].sort((a,b)=>(sort==='most'?b.wearCount-a.wearCount:a.wearCount-b.wearCount)||a.item.name.localeCompare(b.item.name));
  },[insights,sort]);
  const recorded=insights.reduce((total,value)=>total+value.wearCount,0);
  const neverWorn=insights.filter(value=>value.wearCount===0).length;
  function garmentRow(insight:GarmentInsight){
    return <View style={styles.garment} key={insight.item.id}>
      <GarmentPhoto url={snapshot?.photos[insight.item.id]} label={insight.item.category} color={insight.item.color}/>
      <View style={styles.garmentCopy}><Text style={styles.garmentName}>{insight.item.name}</Text><Text style={shared.body}>{insight.item.category}</Text>
        <Text style={styles.small}>{insight.lastWorn?'Last logged '+insight.lastWorn:'No recorded wear'}</Text>
        {insight.costPerWear!==null&&<Text style={styles.small}>{new Intl.NumberFormat('en-BE',{style:'currency',currency:'EUR'}).format(insight.costPerWear)} per wear</Text>}
      </View>
      <View style={styles.wearCount}><Text style={styles.number}>{insight.wearCount}</Text><Text style={styles.small}>wears</Text></View>
    </View>;
  }
  return <Screen eyebrow="Swatchwell Premium" title="Know your wardrobe." subtitle={description}
    onRefresh={()=>void resource.reload()} refreshing={resource.loading}>
    {resource.error&&<View style={shared.card}><Text accessibilityRole="alert" style={styles.error}>Your latest wardrobe insights could not be loaded. {snapshot?'Showing your last confirmed data.':'No statistics are shown until the account data can be verified.'}</Text><NativeButton secondary label="Reload insights" disabled={resource.loading} onPress={()=>void resource.reload()}/></View>}
    {resource.loading&&!snapshot&&<View style={shared.card}><ActivityIndicator color="#243247"/><Text style={shared.body}>Loading your wardrobe and complete wear history…</Text></View>}
    {snapshot&&<>
      <View style={[shared.card,styles.highlight]}>
        <Text style={styles.kicker}>YOUR COLLECTION</Text>
        <View style={styles.stats}>
          {[[wardrobe.length,'Pieces'],[recorded,'Recorded wears'],[neverWorn,'Not logged yet']].map(([value,label])=><View key={String(label)} style={styles.stat}><Text style={styles.big}>{value}</Text><Text style={styles.small}>{label}</Text></View>)}
        </View>
        <Text style={shared.body}>Based on logged wear events for garments still in your wardrobe. An item without a record may still have been worn.</Text>
      </View>
      {wardrobe.length===0?<View style={shared.card}><Text style={shared.cardTitle}>Your wardrobe starts here.</Text><Text style={shared.body}>Add your first garments to see meaningful collection statistics.</Text></View>:<>
        <View style={shared.card}>
          <Text style={shared.cardTitle}>Collection by category</Text>
          {categories.map(category=><View key={category.category} style={styles.categoryRow}>
            <View style={styles.categoryHeading}><Text style={styles.garmentName}>{category.category}</Text><Text style={styles.small}>{category.count}</Text></View>
            <View style={styles.track}><View style={[styles.fill,{width:`${category.count/wardrobe.length*100}%`}]}/></View>
          </View>)}
        </View>
        <View style={shared.card}>
          <Text style={shared.cardTitle}>Your colour palette</Text><Text style={shared.body}>Main and additional garment colours, counted across your collection.</Text>
          <View style={styles.colours}>{colours.slice(0,12).map(value=><View key={value.colour} style={styles.colourTile} accessible accessibilityLabel={value.colour+', '+value.count+' occurrences'}>
            <View style={[styles.swatch,{backgroundColor:value.colour}]}/><Text style={styles.small}>{value.colour}</Text><Text style={styles.small}>{value.count} items</Text>
          </View>)}</View>
        </View>
        <View style={shared.card}>
          <Text style={shared.cardTitle}>Garment insights</Text>
          <ChoiceGroup<'most'|'least'|'cost'> label="View" value={sort} options={[{value:'most',label:'Most worn'},{value:'least',label:'Least logged'},{value:'cost',label:'Cost per wear'}]} onChange={value=>{setSort(value);setShowAll(false);}}/>
          {sort==='cost'&&<Text style={shared.body}>Only items with a saved purchase price and at least one recorded wear can be compared.</Text>}
          {ranked.length===0?<Text style={shared.body}>There is not enough recorded information for this view yet.</Text>:ranked.slice(0,showAll?ranked.length:6).map(garmentRow)}
          {ranked.length>6&&<NativeButton secondary label={showAll?'Show fewer':'Show all '+ranked.length+' garments'} onPress={()=>setShowAll(value=>!value)}/>}
        </View>
      </>}
      <View style={shared.card}>
        <Text style={shared.cardTitle}>Recorded outfit days</Text>
        <Text style={shared.body}>{outfitDays.length} days with at least two garments logged. This is a grouping of recorded garments by date, not a count of confirmed outfits.</Text>
        {outfitDays.slice(0,5).map(value=><View key={value.date} style={styles.categoryHeading}><Text style={styles.garmentName}>{value.date}</Text><Text style={styles.small}>{value.count} garments</Text></View>)}
      </View>
      <NativeButton secondary label="Manage wear history" onPress={()=>router.navigate('/(tabs)/wear-history')}/>
      <Text style={shared.body}>Insights reflect the same account data used by the website. Record wear in Weekly Planner or Wear history, and return here to see your updated statistics.</Text>
    </>}
  </Screen>;
}
const styles=StyleSheet.create({
  highlight:{backgroundColor:'#EEE9DF',borderColor:'#DDD5C7',gap:14},
  kicker:{fontSize:11,fontWeight:'600',letterSpacing:1.2,color:'#756B5C'},
  stats:{flexDirection:'row',gap:9},
  stat:{flex:1,minWidth:0,gap:5},
  big:{color:'#243247',fontSize:27,fontWeight:'500',fontVariant:['tabular-nums']},
  small:{color:'#696B64',fontSize:11,lineHeight:16},
  categoryRow:{gap:6},
  categoryHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
  track:{height:5,backgroundColor:'#EEEAE2',borderRadius:3,overflow:'hidden'},
  fill:{height:'100%',backgroundColor:'#8F816B',borderRadius:3},
  colours:{flexDirection:'row',flexWrap:'wrap',gap:8},
  colourTile:{width:'23%',flexGrow:1,minWidth:66,gap:4},
  swatch:{height:39,borderRadius:4,borderWidth:1,borderColor:'#DED9CE'},
  garment:{flexDirection:'row',alignItems:'center',gap:11,borderTopWidth:1,borderColor:'#E5E1D8',paddingTop:11},
  garmentCopy:{flex:1,minWidth:0,gap:3},
  garmentName:{color:'#243247',fontSize:14,fontWeight:'500',flexShrink:1},
  wearCount:{alignItems:'center',gap:4,minWidth:43},
  number:{color:'#243247',fontSize:22,fontWeight:'500',fontVariant:['tabular-nums']},
  error:{color:'#A33B35',fontSize:14,lineHeight:21},
});
