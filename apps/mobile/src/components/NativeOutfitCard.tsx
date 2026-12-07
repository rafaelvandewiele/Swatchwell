import {memo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {profileMatch,type OutfitRecommendation,type StyleProfile} from '@swatchwell/outfit-engine';
import {PATTERN_LABELS} from '@swatchwell/shared';
import {CATEGORY_LABELS,sortNativeOutfitLayers} from '../lib/native-style-data';
import GarmentPhoto from './GarmentPhoto';
import {NativeButton} from './NativeControls';

export default memo(function NativeOutfitCard({outfit,photos,saved,disabled,onToggle,profile,onRecordWear}:{outfit:OutfitRecommendation;photos:Record<string,string>;saved:boolean;disabled:boolean;onToggle:()=>void;profile?:StyleProfile|null;onRecordWear?:()=>void}){
  const [details,setDetails]=useState(false);
  const match=profile?profileMatch(outfit.items,profile):null;
  return <View style={styles.card}>
    <View style={styles.heading}>
      <View style={styles.headingCopy}>
        <Text style={styles.eyebrow}>OUTFIT HARMONY</Text>
        <Text style={styles.title}>{outfit.rating.replaceAll('_',' ')}</Text>
      </View>
      <View style={styles.score}><Text style={styles.scoreNumber}>{outfit.score}</Text><Text style={styles.scoreUnit}>/ 100</Text></View>
    </View>
    <View style={styles.layers}>
      {sortNativeOutfitLayers(outfit.items).map(item=><View key={item.id} style={styles.layer}>
        <GarmentPhoto url={photos[item.id]} color={item.color} label={CATEGORY_LABELS[item.category]}/>
        <View style={styles.layerInfo}>
          <Text style={styles.category}>{CATEGORY_LABELS[item.category]}</Text>
          <Text style={styles.name}>{item.name}</Text>
          {item.pattern&&PATTERN_LABELS[item.pattern]&&<Text style={styles.pattern}>{PATTERN_LABELS[item.pattern]}</Text>}
          <View style={styles.swatches}>{[item.color,...(item.extraColors??[])].map((color,index)=><View key={index} accessible accessibilityLabel={color} style={[styles.swatch,{backgroundColor:color}]}/>)}</View>
        </View>
      </View>)}
    </View>
    {profile&&match&&<View style={styles.profile}>
      <Text style={styles.profileName}>{profile.name}</Text>
      {profile.preferred_categories.length>0&&<Text style={styles.body}>Preferred categories matched: {match.categories}/{match.total}</Text>}
      {profile.preferred_colours.length>0&&<Text style={styles.body}>Preferred colours matched: {match.colours}/{match.total}</Text>}
      <Text style={styles.body}>Formality: {match.formality>0?'supports your chosen level':match.formality<0?'less aligned with your chosen level':'mixed or neutral'}</Text>
    </View>}
    <Pressable accessibilityRole="button" accessibilityState={{expanded:details}} style={styles.details} onPress={()=>setDetails(value=>!value)}>
      <Text style={styles.detailsText}>{details?'Hide styling notes':'Why this works'}</Text>
      <View style={[styles.chevron,details&&styles.chevronUp]}/>
    </Pressable>
    {details&&<View style={styles.notes}>{outfit.explanation.map((line,index)=><Text style={styles.body} key={index}>{line}</Text>)}</View>}
    <Pressable accessibilityRole="button" accessibilityState={{disabled,selected:saved}} disabled={disabled} onPress={onToggle} style={({pressed})=>[styles.save,saved&&styles.saved,(pressed||disabled)&&styles.muted]}>
      <Text style={[styles.saveText,saved&&styles.savedText]}>{saved?'Remove from favourites':'Save outfit'}</Text>
    </Pressable>
    {onRecordWear&&<NativeButton secondary label="Record wear" accessibilityLabel={'Record wear for outfit with '+outfit.items.map(item=>item.name).join(', ')} disabled={disabled} onPress={onRecordWear}/>}
  </View>;
});
const styles=StyleSheet.create({
  card:{padding:18,gap:12,borderRadius:10,backgroundColor:'#FFFEFA',borderWidth:1,borderColor:'#E5E1D8'},
  heading:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:12},
  headingCopy:{flex:1,minWidth:0,gap:4},
  eyebrow:{color:'#756B5C',fontSize:10,letterSpacing:1.2,fontWeight:'600'},
  title:{fontSize:19,color:'#243247',fontWeight:'600',textTransform:'capitalize'},
  score:{flexDirection:'row',alignItems:'baseline',gap:4,padding:10,borderRadius:7,backgroundColor:'#EEEAE2'},
  scoreNumber:{color:'#243247',fontSize:26,fontWeight:'500',fontVariant:['tabular-nums']},
  scoreUnit:{color:'#696B64',fontSize:12},
  layers:{gap:10},
  layer:{flexDirection:'row',gap:13,alignItems:'center'},
  layerInfo:{flex:1,minWidth:0,gap:4},
  category:{color:'#756B5C',fontSize:11,fontWeight:'600'},
  name:{fontSize:15,color:'#243247',fontWeight:'500'},
  pattern:{color:'#696B64',fontSize:12},
  swatches:{flexDirection:'row',flexWrap:'wrap',gap:5},
  swatch:{width:15,height:15,borderRadius:3,borderWidth:1,borderColor:'#DED6C8'},
  details:{borderTopWidth:1,borderColor:'#E5E1D8',minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:3},
  detailsText:{color:'#243247',fontSize:13,fontWeight:'500'},
  chevron:{height:8,width:8,borderBottomWidth:1.5,borderRightWidth:1.5,borderColor:'#756B5C',transform:[{rotate:'45deg'}]},
  chevronUp:{transform:[{rotate:'225deg'}]},
  notes:{gap:6},
  profile:{padding:12,borderRadius:6,backgroundColor:'#F7F6F1',gap:5},
  profileName:{fontSize:14,fontWeight:'600',color:'#243247'},
  body:{fontSize:13,lineHeight:20,color:'#696B64'},
  save:{minHeight:46,justifyContent:'center',alignItems:'center',padding:12,borderRadius:6,backgroundColor:'#243247',borderWidth:1,borderColor:'#243247'},
  saved:{backgroundColor:'#FFFEFA',borderColor:'#DED9CE'},
  muted:{opacity:.55},
  saveText:{fontSize:14,color:'#FFFFFF',fontWeight:'600',textAlign:'center'},
  savedText:{color:'#243247'},
});
