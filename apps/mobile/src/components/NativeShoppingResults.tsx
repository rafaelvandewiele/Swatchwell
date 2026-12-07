import {StyleSheet,Text,View} from 'react-native';
import type {ShoppingResult} from '@swatchwell/outfit-engine';
import {PATTERN_LABELS,type ClothingItem} from '@swatchwell/shared';
import {CATEGORY_LABELS,sortNativeOutfitLayers} from '../lib/native-style-data';
import GarmentPhoto from './GarmentPhoto';
import {styles as shared} from './Screen';

export function ShoppingSwatches({item}:{item:Pick<ClothingItem,'color'|'extraColors'>}){
  return <View style={styles.swatches} accessible accessibilityLabel={'Colours: '+[item.color,...(item.extraColors??[])].join(', ')}>
    {[item.color,...(item.extraColors??[])].map((colour,index)=><View key={colour+index} style={[styles.swatch,{backgroundColor:colour}]}/>)}
  </View>;
}

/** Candidate-inclusive examples are read-only: the proposed piece is not an
 * owned garment and must never enter favourite or wear-history actions. */
export default function NativeShoppingResults({result,photos,photo}:{result:ShoppingResult;photos:Record<string,string>;photo:string|null}){
  return <>
    <View style={shared.card}>
      <Text style={shared.eyebrow}>YOUR SHOPPING CHECK</Text>
      <Text accessibilityRole="header" style={styles.title}>{result.candidate.name}</Text>
      <Text style={shared.body}>{result.categoryGap?'This would add a category you do not own yet.':'You already own pieces in this category.'}</Text>
      <Text style={styles.detail}>Compared with {result.ownedCount} pieces in your wardrobe. Examples use your full collection.</Text>
    </View>
    <View style={shared.card}>
      <Text accessibilityRole="header" style={shared.cardTitle}>Similar pieces you own</Text>
      {result.similar.length===0?<Text style={shared.body}>No piece in this category has a very similar main colour.</Text>:
        result.similar.slice(0,8).map(match=><View key={match.garment.id} style={styles.layer}>
          <GarmentPhoto url={photos[match.garment.id]} color={match.garment.color} label={CATEGORY_LABELS[match.garment.category]}/>
          <View style={styles.info}>
            <Text style={styles.name}>{match.garment.name}</Text>
            <Text style={styles.detail}>{match.samePattern&&match.samePalette?'Similar colour palette and the same pattern.':'A similar main colour, with a different palette or pattern.'}</Text>
            <ShoppingSwatches item={match.garment}/>
          </View>
        </View>)}
      {result.similar.length>8&&<Text style={styles.detail}>Showing 8 of {result.similar.length} similar pieces.</Text>}
    </View>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={shared.cardTitle}>Ways you could wear it</Text>
      <Text style={shared.body}>Up to six examples with the proposed piece and clothes you already own. The score describes colour and pattern harmony.</Text>
    </View>
    {result.outfits.length===0?<View style={shared.card}>
      <Text style={shared.body}>No outfit can be formed with the current wardrobe.</Text>
      {result.missingBasics.map(missing=><Text key={missing} style={shared.body}>{missing==='top'?'A shirt, T-shirt or polo is missing.':'Trousers are missing.'}</Text>)}
    </View>:result.outfits.map((outfit,index)=><View key={outfit.id} style={shared.card}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[shared.cardTitle,styles.flex]}>Example {index+1}</Text>
        <Text accessibilityLabel={'Harmony score '+outfit.score+' out of 100'} style={styles.score}>{outfit.score}<Text style={styles.scoreUnit}> / 100</Text></Text>
      </View>
      <Text style={shared.body}>{outfit.score>=75?'Good colour and pattern harmony in this example.':outfit.score>=60?'Some coordination is possible. Compare the pieces in person.':'This example has weaker colour or pattern harmony.'}</Text>
      {sortNativeOutfitLayers(outfit.items).map(item=>{
        const proposed=item.id===result.candidate.id;
        return <View key={item.id} style={[styles.layer,proposed&&styles.proposed]}>
          <GarmentPhoto url={proposed?photo??undefined:photos[item.id]} color={item.color} label={CATEGORY_LABELS[item.category]}/>
          <View style={styles.info}>
            <Text style={[styles.status,proposed&&styles.proposedText]}>{proposed?'PROPOSED PIECE':'OWNED'}</Text>
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.detail}>{CATEGORY_LABELS[item.category]}{item.pattern?' · '+PATTERN_LABELS[item.pattern]:''}</Text>
            <ShoppingSwatches item={item}/>
          </View>
        </View>;
      })}
    </View>)}
  </>;
}

const styles=StyleSheet.create({
  title:{fontSize:24,lineHeight:31,color:'#243247',fontWeight:'500'},
  section:{gap:8},
  heading:{flexDirection:'row',alignItems:'center',gap:12,justifyContent:'space-between'},
  flex:{flex:1,minWidth:0},
  score:{fontSize:24,fontWeight:'500',color:'#243247',fontVariant:['tabular-nums']},
  scoreUnit:{fontSize:12,color:'#756B5C'},
  layer:{flexDirection:'row',gap:12,alignItems:'center'},
  proposed:{padding:10,borderWidth:1,borderColor:'#CCC3AD',backgroundColor:'#F3EEE3',borderRadius:8},
  proposedText:{color:'#665735'},
  info:{flex:1,minWidth:0,gap:5},
  name:{fontSize:15,lineHeight:21,fontWeight:'500',color:'#243247'},
  status:{fontSize:10,fontWeight:'600',letterSpacing:1,color:'#55745D'},
  detail:{fontSize:12,lineHeight:18,color:'#756B5C'},
  swatches:{flexDirection:'row',flexWrap:'wrap',gap:5},
  swatch:{width:18,height:18,borderRadius:4,borderWidth:1,borderColor:'#D8D0C2'},
});
