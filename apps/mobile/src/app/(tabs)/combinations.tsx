import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {getFirstColourOptions,getMatchingShirtColours,getMatchingThirdColours,type FirstGarment,type GarmentColour} from '@swatchwell/color-engine';
import NativePremiumGate from '../../components/NativePremiumGate';
import NativeColourIllustration from '../../components/NativeColourIllustration';
import Screen,{styles as shared} from '../../components/Screen';
import {ChoiceGroup,NativeButton} from '../../components/NativeControls';
import {buildNativeColourPreview,type NativeColourStage} from '../../lib/native-colour-preview';

const description='Discover a considered palette, one garment at a time.';
const progressSteps=['Starting piece','First colour','Shirt colour','Final colour','Complete'] as const;
export default function CombinationsScreen(){
  return <NativePremiumGate feature="Colour combinations" description={description}>{accountId=><ColourWizard key={accountId}/>}</NativePremiumGate>;
}

function ColourWizard(){
  const [start,setStart]=useState<FirstGarment>('upper');
  const [first,setFirst]=useState<GarmentColour|null>(null);
  const [shirt,setShirt]=useState<GarmentColour|null>(null);
  const [third,setThird]=useState<GarmentColour|null>(null);
  const [step,setStep]=useState<NativeColourStage>(0);
  const progressLabel='Step '+(step+1)+' of '+progressSteps.length+': '+progressSteps[step];
  const firstOptions=useMemo(()=>getFirstColourOptions(start),[start]);
  const shirtOptions=useMemo(()=>first?getMatchingShirtColours(start,first.hex):[],[start,first]);
  const thirdOptions=useMemo(()=>first&&shirt?getMatchingThirdColours(start,first.hex,shirt.hex):[],[start,first,shirt]);
  const preview=useMemo(()=>buildNativeColourPreview({start,first,shirt,third,step}),[start,first,shirt,third,step]);
  const result=preview.combination;
  const options=step===1?firstOptions:step===2?shirtOptions:step===3?thirdOptions:[];
  const selection=step===1?first:step===2?shirt:third;
  const label=step===1?(start==='upper'?'Upper layer':'Trousers'):step===2?'Shirt':(start==='upper'?'Trousers':'Upper layer');
  function reset(next:FirstGarment=start){setStart(next);setFirst(null);setShirt(null);setThird(null);setStep(0);}
  function choose(colour:GarmentColour){
    if(step===1){if(first?.hex!==colour.hex){setFirst(colour);setShirt(null);setThird(null);}}
    if(step===2){if(shirt?.hex!==colour.hex){setShirt(colour);setThird(null);}}
    if(step===3)setThird(colour);
  }
  return <Screen eyebrow="Swatchwell Premium" title="Colours, in harmony." subtitle={description}>
    <View style={styles.progress} accessible accessibilityRole="progressbar" accessibilityLabel="Colour combination progress"
      accessibilityValue={{min:1,max:progressSteps.length,now:step+1,text:progressLabel}}>
      {progressSteps.map((label,index)=><View key={label} accessible={false} style={[styles.segment,index<=step&&styles.activeSegment]}/>)}
    </View>
    <View style={[shared.card,styles.preview]}>
      <NativeColourIllustration preview={preview} step={step}/>
      <Text style={styles.kicker}>YOUR PALETTE</Text>
      <View style={styles.previewRows}>
        {([{label:'Upper layer',colour:preview.colours.upper},{label:'Shirt',colour:preview.colours.shirt},{label:'Trousers',colour:preview.colours.trousers}]).map(row=><View key={row.label} style={styles.previewRow}>
          <View accessible={false} style={[styles.previewSwatch,{backgroundColor:row.colour?.hex??'#E1DBCF'}]}/>
          <View style={styles.previewCopy}><Text style={styles.kicker}>{row.label}</Text><Text style={styles.name}>{row.colour?.name??'Not selected'}</Text>{row.colour&&<Text style={styles.colourValue}>{row.colour.hex}</Text>}</View>
        </View>)}
      </View>
      <Text style={shared.body}>Colour study · actual fabrics and lighting may vary.</Text>
    </View>
    <View style={shared.card}>
      {step===0?<><Text style={shared.cardTitle}>Choose your starting piece</Text>
        <Text style={shared.body}>The following choices are restricted to curated combinations that work together.</Text>
        <ChoiceGroup<FirstGarment> label="Start with" value={start} options={[{value:'upper',label:'Upper layer'},{value:'trousers',label:'Trousers'}]} onChange={value=>reset(value)}/>
        <NativeButton label="Choose a colour" onPress={()=>setStep(1)}/>
      </>:step===4?<><Text style={shared.cardTitle}>{result?'Your complete combination':'Review your combination'}</Text><Text style={shared.body}>{result?.note??'Go back to review the last colour, or start a new combination.'}</Text>
        <NativeButton label="Create another combination" onPress={()=>reset()}/><NativeButton secondary label="Previous" onPress={()=>setStep(3)}/>
      </>:<>
        <Text style={shared.cardTitle}>{label}</Text>
        <Text style={shared.body}>{step===1?'Choose the colour you want to build around.':step===2?'Only shirt colours that complement your first choice remain.':'Only colours completing an approved outfit remain.'}</Text>
        <View style={styles.options}>{options.map(colour=><Pressable key={colour.hex} accessibilityRole="radio" accessibilityState={{checked:selection?.hex===colour.hex}} accessibilityLabel={colour.name+', '+colour.hex} onPress={()=>choose(colour)} style={({pressed})=>[styles.option,selection?.hex===colour.hex&&styles.selected,pressed&&styles.pressed]}>
          <View style={[styles.swatch,{backgroundColor:colour.hex}]}/><Text style={styles.optionName}>{colour.name}</Text>
        </Pressable>)}</View>
        <View style={styles.actions}><NativeButton style={styles.flex} secondary label="Previous" onPress={()=>setStep(step===1?0:step===2?1:step===3?2:3)}/><NativeButton style={styles.flex} label={step===3?'View combination':'Continue'} disabled={!selection||(step===3&&!result)} onPress={()=>{if(step===1)setStep(2);else if(step===2)setStep(3);else if(step===3&&result)setStep(4);}}/></View>
        <NativeButton secondary label="Start over" onPress={()=>reset()}/>
      </>}
    </View>
  </Screen>;
}

const styles=StyleSheet.create({
  progress:{flexDirection:'row',gap:6},
  segment:{flex:1,height:4,borderRadius:2,backgroundColor:'#DED9CE'},
  activeSegment:{backgroundColor:'#243247'},
  preview:{backgroundColor:'#EEE9DF',borderColor:'#DDD5C7',gap:13},
  kicker:{fontSize:11,fontWeight:'600',color:'#756B5C',letterSpacing:.6},
  previewRows:{gap:7},
  previewRow:{flexDirection:'row',alignItems:'center',gap:12},
  previewSwatch:{width:44,height:36,borderRadius:5,borderWidth:1,borderColor:'#D0C8BC'},
  previewCopy:{flex:1,gap:5},
  name:{fontSize:15,color:'#243247',fontWeight:'500'},
  colourValue:{fontSize:11,color:'#756B5C'},
  options:{flexDirection:'row',flexWrap:'wrap',gap:8},
  option:{width:'48%',flexGrow:1,minHeight:77,alignItems:'center',gap:6,padding:8,borderRadius:6,borderWidth:1,borderColor:'#DED9CE',backgroundColor:'#FBFAF7'},
  selected:{borderWidth:2,borderColor:'#243247',padding:7},
  pressed:{opacity:.7},
  swatch:{height:42,width:'100%',borderRadius:4,borderWidth:1,borderColor:'#DED6C8'},
  optionName:{fontSize:12,fontWeight:'500',textAlign:'center',color:'#243247'},
  actions:{flexDirection:'row',gap:8},
  flex:{flex:1},
});
