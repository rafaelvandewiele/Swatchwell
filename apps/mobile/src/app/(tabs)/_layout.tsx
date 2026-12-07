import { Tabs, useRouter, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const destinations = [
  { title: 'Home', path: '/(tabs)' },
  { title: 'Wardrobe', path: '/(tabs)/wardrobe' },
  { title: 'Colors', path: '/(tabs)/colors' },
  { title: 'Outfits', path: '/(tabs)/outfits' },
  { title: 'Colour combinations', path: '/(tabs)/combinations' },
  { title: 'Weekly planner', path: '/(tabs)/planner' },
  { title: 'Style profiles', path: '/(tabs)/style-profiles' },
  { title: 'Shopping check', path: '/(tabs)/shopping' },
  { title: 'Travel capsule', path: '/(tabs)/travel' },
  { title: 'Wear history', path: '/(tabs)/wear-history' },
  { title: 'Outfit rotation', path: '/(tabs)/outfit-rotation' },
  { title: 'Wardrobe insights', path: '/(tabs)/insights' },
  { title: 'Account', path: '/(tabs)/account' },
] as const;

export default function TabLayout() {
  const [open, setOpen] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);
  const router = useRouter();
  const pathname = usePathname();
  return (
    <SafeAreaView edges={['bottom','left','right']} style={styles.root}>
      <SafeAreaView edges={['top']} style={styles.headerSafe}>
        <View style={styles.header}>
          <Pressable onPress={() => router.navigate('/(tabs)')} accessibilityRole="button" accessibilityLabel="Swatchwell, Home">
            <Image source={require('../../../assets/logo.png')} style={styles.logo} resizeMode="contain"/>
          </Pressable>
          <Pressable style={styles.trigger} accessibilityRole="button" accessibilityLabel="Open navigation" accessibilityState={{ expanded: open }} onPress={() => setOpen(true)}>
            <View style={styles.line}/><View style={styles.line}/><View style={styles.line}/>
          </Pressable>
        </View>
      </SafeAreaView>
      <Tabs tabBar={() => null} screenOptions={{ headerShown: false }}>
        {['index','wardrobe','colors','outfits','combinations','planner','style-profiles','shopping','travel','wear-history','outfit-rotation','insights','account'].map((name,index) => <Tabs.Screen key={name} name={name} options={{title:destinations[index].title}}/>)}
      </Tabs>
      <Modal visible={open} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessible={false}/>
          <SafeAreaView edges={['top','right','left','bottom']} pointerEvents="box-none" style={styles.menuSafe}>
            <View style={styles.panel} accessibilityViewIsModal>
              <View style={styles.menuHeading}><Text style={styles.menuTitle}>Menu</Text><Pressable accessibilityRole="button" accessibilityLabel="Close navigation" onPress={() => setOpen(false)} style={styles.close}><Text style={styles.closeText}>×</Text></Pressable></View>
              <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
                {destinations.map(({title,path}) => {
                  const active = pathname === path.replace('/(tabs)', '') || (title === 'Home' && pathname === '/');
                  return <Pressable key={path} accessibilityRole="button" accessibilityState={{selected:active}} style={[styles.item,active && styles.active]} onPress={() => {setOpen(false);router.navigate(path);}}>
                    <Text style={styles.itemText}>{title}</Text>{(['Colour combinations','Weekly planner','Style profiles','Shopping check','Travel capsule','Wear history','Outfit rotation','Wardrobe insights'] as string[]).includes(title)&&<Text style={styles.premiumLabel}>Premium</Text>}<View style={styles.chevron}/>
                  </Pressable>;
                })}
              </ScrollView>
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:{flex:1,backgroundColor:'#F7F6F1'},
  headerSafe:{backgroundColor:'#FBFAF7'},
  header:{height:64,paddingHorizontal:20,flexDirection:'row',justifyContent:'space-between',alignItems:'center',borderBottomWidth:1,borderBottomColor:'#E5E1D8'},
  logo:{width:154,height:42},
  trigger:{width:44,height:44,borderWidth:1,borderColor:'#DED9CE',borderRadius:8,alignItems:'center',justifyContent:'center',gap:4,backgroundColor:'#FFFEFA'},
  line:{width:19,height:1.6,backgroundColor:'#243247',borderRadius:1},
  overlay:{flex:1,backgroundColor:'rgba(36,50,71,0.22)'},
  menuSafe:{flex:1,paddingHorizontal:16,paddingTop:12,alignItems:'flex-end'},
  panel:{width:'100%',maxWidth:330,maxHeight:'85%',backgroundColor:'#FFFEFA',borderRadius:12,padding:12,borderColor:'#E5E1D8',borderWidth:1,elevation:8,shadowColor:'#243247',shadowOpacity:.15,shadowRadius:20,shadowOffset:{width:0,height:8}},
  menuHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingLeft:12,borderBottomWidth:1,borderBottomColor:'#E5E1D8',marginBottom:6},
  menuTitle:{fontSize:12,fontWeight:'600',color:'#756B5C',letterSpacing:1.4,textTransform:'uppercase'},
  close:{width:44,height:44,alignItems:'center',justifyContent:'center'},
  closeText:{fontSize:28,color:'#243247'},
  item:{minHeight:50,paddingHorizontal:14,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderRadius:6},
  active:{backgroundColor:'#EEEAE2'},
  itemText:{fontSize:15,color:'#243247',fontWeight:'500',flex:1,flexShrink:1},
  premiumLabel:{fontSize:10,color:'#756B5C',marginHorizontal:9},
  chevron:{height:8,width:8,borderTopWidth:1.5,borderRightWidth:1.5,borderColor:'#8C806D',transform:[{rotate:'45deg'}]},
});
