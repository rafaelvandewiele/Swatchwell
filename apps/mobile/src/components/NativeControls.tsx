import {Pressable,StyleSheet,Text,View,type StyleProp,type ViewStyle} from 'react-native';
export function NativeButton({label,accessibilityLabel,onPress,disabled=false,secondary=false,style}:{label:string;accessibilityLabel?:string;onPress:()=>void;disabled?:boolean;secondary?:boolean;style?:StyleProp<ViewStyle>}){
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel??label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.button,secondary&&styles.secondary,style,(pressed||disabled)&&styles.muted]}>
    <Text style={[styles.buttonText,secondary&&styles.secondaryText]}>{label}</Text>
  </Pressable>;
}
export function ChoiceGroup<T extends string>({label,options,value,onChange,disabled=false}:{label:string;options:readonly {value:T;label:string}[];value:T;onChange:(value:T)=>void;disabled?:boolean}){
  return <View style={styles.group}>
    <Text style={styles.label}>{label}</Text>
    <View style={styles.choices}>{options.map(option=><Pressable key={option.value} accessibilityRole="radio" accessibilityState={{checked:value===option.value,disabled}} disabled={disabled} onPress={()=>onChange(option.value)} style={({pressed})=>[styles.choice,value===option.value&&styles.selected,(pressed||disabled)&&styles.muted]}>
      <Text style={[styles.choiceText,value===option.value&&styles.selectedText]}>{option.label}</Text>
    </Pressable>)}</View>
  </View>;
}
const styles=StyleSheet.create({
  button:{minHeight:46,justifyContent:'center',alignItems:'center',borderRadius:6,paddingHorizontal:14,paddingVertical:11,backgroundColor:'#243247',borderWidth:1,borderColor:'#243247'},
  buttonText:{color:'#FFFFFF',fontSize:14,fontWeight:'600',textAlign:'center'},
  secondary:{backgroundColor:'#FFFEFA',borderColor:'#DED9CE'},
  secondaryText:{color:'#243247'},
  muted:{opacity:.58},
  group:{gap:8},
  label:{fontSize:12,fontWeight:'600',color:'#756B5C'},
  choices:{flexDirection:'row',flexWrap:'wrap',gap:7},
  choice:{minHeight:44,maxWidth:'100%',justifyContent:'center',paddingHorizontal:12,paddingVertical:8,backgroundColor:'#FFFEFA',borderWidth:1,borderColor:'#DED9CE',borderRadius:6},
  selected:{backgroundColor:'#243247',borderColor:'#243247'},
  choiceText:{fontSize:13,color:'#243247'},
  selectedText:{color:'#FFFFFF',fontWeight:'500'},
});
