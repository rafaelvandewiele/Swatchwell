import {useState} from 'react';
import {Image,StyleSheet,Text,View,type StyleProp,type ViewStyle} from 'react-native';
import {isValidHex} from '@swatchwell/color-engine';

/** Contained product photos. A swatch appears if an image is unavailable,
 * not a stretched thumbnail, and the next signed URL can retry loading. */
export default function GarmentPhoto({url,color,label,style}:{url?:string;color:string;label:string;style?:StyleProp<ViewStyle>}){
  const [failedUrl,setFailedUrl]=useState<string>();
  const visible=Boolean(url&&url!==failedUrl);
  return <View style={[styles.root,style]} accessible={false}>
    {visible?<Image source={{uri:url}} resizeMode="contain" accessible={false} style={styles.photo} onError={()=>setFailedUrl(url)}/>:
      <View style={styles.placeholder}>
        <View style={[styles.swatch,{backgroundColor:isValidHex(color)?color:'#C9C1B5'}]}/>
        <Text style={styles.label} numberOfLines={1}>{label}</Text>
      </View>}
  </View>;
}
const styles=StyleSheet.create({
  root:{width:76,height:86,borderRadius:6,overflow:'hidden',backgroundColor:'#F1EEE7',borderWidth:1,borderColor:'#E5E1D8'},
  photo:{width:'100%',height:'100%'},
  placeholder:{flex:1,padding:7,alignItems:'center',justifyContent:'center',gap:6},
  swatch:{width:30,height:30,borderRadius:5,borderWidth:1,borderColor:'#DED6C8'},
  label:{fontSize:9,color:'#756B5C',textAlign:'center'},
});
