import {useMemo} from 'react';
import {ActivityIndicator,Image,Pressable,Text,View,StyleSheet} from 'react-native';
import {useRouter} from 'expo-router';
import {getSubSeasonalPalette} from '@swatchwell/color-engine';
import {reconcileFavouriteOutfits} from '@swatchwell/outfit-engine';
import Screen,{styles as shared} from '../../components/Screen';
import GarmentPhoto from '../../components/GarmentPhoto';
import {useNativeAccount} from '../../lib/native-account';
import {useNativeDashboard} from '../../lib/use-native-dashboard';

function Arrow(){return <View style={styles.arrow}/>;}
export default function HomeScreen(){
  const router=useRouter();
  const {account,status,plan,refreshAccount}=useNativeAccount();
  const {snapshot,loading,error,reload}=useNativeDashboard();
  const signedIn=status==='ready'&&Boolean(account);
  const data=snapshot?.data;
  const palette=data?.analysis?getSubSeasonalPalette(data.analysis.subSeason):null;
  const favouriteCount=useMemo(()=>data?reconcileFavouriteOutfits(data.savedOutfits,data.wardrobe.map(garment=>garment.item),data.analysis?.season).length:null,[data]);
  const categoryCount=data?new Set(data.wardrobe.map(garment=>garment.item.category)).size:null;
  const title=signedIn&&account?.firstName?'Welcome back, '+account.firstName+'.':'Your personal style';
  return <Screen title={title} subtitle={signedIn?'Your wardrobe, thoughtfully connected.':'A more considered way to dress.'}
    onRefresh={signedIn?()=>{void reload();void refreshAccount();}:undefined} refreshing={Boolean(signedIn&&loading)}>
    {status==='loading'?<View style={shared.card}><ActivityIndicator color="#243247"/><Text style={shared.body}>Preparing your account…</Text></View>:
    status==='error'?<View style={shared.card}><Text style={shared.cardTitle}>Account unavailable</Text><Text style={shared.body}>We could not verify your account. Your saved wardrobe has not been changed.</Text><Pressable accessibilityRole="button" style={styles.secondary} onPress={()=>void refreshAccount()}><Text style={styles.secondaryText}>Retry</Text></Pressable></View>:
    status==='unconfigured'?<View style={shared.card}><Text style={shared.body}>Account storage is not configured in this build.</Text></View>:
    signedIn?<>
      <View style={styles.accountRow}><Text style={styles.accountEmail} numberOfLines={1}>{account?.email}</Text>{plan&&<Text style={styles.plan}>{plan.premium?'Premium':'Free'}</Text>}</View>
      {error&&<View style={shared.card}><Text accessibilityRole="alert" style={styles.error}>Your latest wardrobe could not be loaded. {data?'Showing your last confirmed collection.':'Pull down or retry.'}</Text><Pressable accessibilityRole="button" style={styles.secondary} onPress={()=>void reload()}><Text style={styles.secondaryText}>Retry</Text></Pressable></View>}
      <View style={styles.stats}>
        {[[data?.wardrobe.length,'Pieces'],[categoryCount,'Categories'],[favouriteCount,'Favourites']].map(([value,label])=><View key={String(label)} style={styles.stat}><Text style={styles.statNumber}>{value??'—'}</Text><Text style={styles.statLabel}>{label}</Text></View>)}
      </View>
      <View style={[shared.card,styles.feature]}>
        <Text style={styles.eyebrow}>YOUR COLOUR PROFILE</Text>
        <Text style={shared.cardTitle}>{palette?.label??(data?'Discover your colours':'Loading your profile…')}</Text>
        <Text style={shared.body}>{palette?(data?.analysis?.status==='needs_review'?'A starting palette based on your saved answers.':'Your saved seasonal palette, shared across devices.'):'Find a palette that complements your personal style.'}</Text>
        {palette&&<View style={styles.palette}>{palette.colors.slice(0,6).map(color=><View key={color.hex} accessible accessibilityLabel={color.name+' '+color.hex} style={[styles.swatch,{backgroundColor:color.hex}]}/>)}</View>}
        <Pressable accessibilityRole="button" style={({pressed})=>[styles.primary,pressed&&styles.pressedDark]} onPress={()=>router.navigate('/(tabs)/colors')}><Text style={styles.primaryText}>{palette?'Explore your palette':'Explore your colours'}</Text><Arrow/></Pressable>
      </View>
      <View style={styles.heading}><Text style={styles.sectionTitle}>Your wardrobe</Text><Pressable accessibilityRole="button" style={styles.linkButton} onPress={()=>router.navigate('/(tabs)/wardrobe')}><Text style={styles.linkText}>View all</Text></Pressable></View>
      {data?.wardrobe.length?data.wardrobe.slice(0,3).map(garment=><Pressable key={garment.item.id} accessibilityRole="button" accessibilityLabel={'Open wardrobe, '+garment.item.name} style={({pressed})=>[styles.garmentRow,pressed&&styles.pressed]} onPress={()=>router.navigate('/(tabs)/wardrobe')}>
        <GarmentPhoto url={snapshot?.photos[garment.item.id]} color={garment.item.color} label={garment.categoryLabel}/>
        <View style={styles.garmentInfo}><Text style={styles.garmentName}>{garment.item.name}</Text><Text style={shared.body}>{garment.categoryLabel}{garment.brand?' · '+garment.brand:''}</Text></View>
        <View style={styles.darkArrow}/>
      </Pressable>):<View style={shared.card}><Text style={shared.body}>{loading?'Loading your collection…':data?'Your wardrobe starts with a single piece.':'Your collection is not available yet.'}</Text>{data&&<Pressable accessibilityRole="button" style={styles.secondary} onPress={()=>router.navigate('/(tabs)/wardrobe')}><Text style={styles.secondaryText}>Open wardrobe</Text></Pressable>}</View>}
      <Pressable accessibilityRole="button" style={({pressed})=>[shared.card,pressed&&styles.pressed]} onPress={()=>router.navigate('/(tabs)/outfits')}><Text style={styles.eyebrow}>STYLE INSPIRATION</Text><Text style={shared.cardTitle}>Discover new combinations</Text><Text style={shared.body}>Generate outfits from the clothing you already own and revisit your favourites.</Text><View style={styles.heading}><Text style={styles.linkText}>Explore outfits</Text><View style={styles.darkArrow}/></View></Pressable>
      <View style={styles.heading}><Text style={styles.sectionTitle}>Swatchwell Premium</Text></View>
      {([{title:'Colour combinations',text:'Build a curated three-piece palette.',path:'/(tabs)/combinations'},{title:'Weekly planner',text:'Plan seven days with your own clothes.',path:'/(tabs)/planner'},{title:'Style profiles',text:'Save preferences for the different ways you dress.',path:'/(tabs)/style-profiles'},{title:'Shopping check',text:'Consider a new piece with the wardrobe you own.',path:'/(tabs)/shopping'},{title:'Travel capsule',text:'Pack a considered wardrobe for your next trip.',path:'/(tabs)/travel'},{title:'Wear history',text:'Record what you wore and keep your history in order.',path:'/(tabs)/wear-history'},{title:'Wardrobe insights',text:'Understand your collection and wear history.',path:'/(tabs)/insights'}] as const).map(feature=><Pressable key={feature.title} accessibilityRole="button" style={({pressed})=>[shared.card,pressed&&styles.pressed]} onPress={()=>router.navigate(feature.path)}><View style={styles.heading}><Text style={shared.cardTitle}>{feature.title}</Text><View style={styles.darkArrow}/></View><Text style={shared.body}>{feature.text}</Text></Pressable>)}
    </>:<>
      <View style={styles.editorial}>
        <Image source={require('../../../assets/style-editorial.jpg')} style={styles.editorialImage} resizeMode="cover" accessible={false}/>
        <View style={styles.editorialCaption}><Text style={styles.editorialTitle}>The art of personal style</Text><Text style={styles.eyebrow}>SWATCHWELL.</Text></View>
      </View>
      <View style={[shared.card,styles.feature]}><Text style={shared.cardTitle}>Your wardrobe, wherever you go.</Text><Text style={shared.body}>Sign in with the account you already use on Swatchwell. Your clothes, colour profile and favourites are shared across the app and both websites.</Text>
        <Pressable accessibilityRole="button" style={({pressed})=>[styles.primary,pressed&&styles.pressedDark]} onPress={()=>router.navigate('/(tabs)/account')}><Text style={styles.primaryText}>Sign in or create an account</Text><Arrow/></Pressable>
      </View>
    </>}
  </Screen>;
}
const styles=StyleSheet.create({
  editorial:{borderWidth:1,borderColor:'#DED6C8',backgroundColor:'#FFFEFA',borderRadius:10,overflow:'hidden'},
  editorialImage:{width:'100%',aspectRatio:1.25},
  editorialCaption:{padding:14,flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},
  editorialTitle:{color:'#243247',fontSize:15,fontWeight:'500',flexShrink:1},
  accountRow:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},
  accountEmail:{flex:1,color:'#696B64',fontSize:13},
  plan:{color:'#243247',fontSize:12,backgroundColor:'#EEEAE2',paddingHorizontal:9,paddingVertical:5,borderRadius:5},
  stats:{flexDirection:'row',gap:8},
  stat:{flex:1,minWidth:0,backgroundColor:'#FFFEFA',borderWidth:1,borderColor:'#E5E1D8',borderRadius:8,padding:11,gap:5},
  statNumber:{color:'#243247',fontSize:26,fontWeight:'500',fontVariant:['tabular-nums']},
  statLabel:{color:'#696B64',fontSize:11},
  pressed:{backgroundColor:'#EEEAE2'},
  pressedDark:{opacity:.8},
  feature:{backgroundColor:'#EEE9DF',borderColor:'#DDD5C7',padding:20},
  primary:{backgroundColor:'#243247',minHeight:48,borderRadius:6,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:10,gap:12},
  primaryText:{color:'#FFFEFA',fontSize:14,fontWeight:'600',flexShrink:1},
  secondary:{minHeight:44,borderWidth:1,borderColor:'#DED9CE',borderRadius:6,padding:12,alignItems:'center',justifyContent:'center'},
  secondaryText:{color:'#243247',fontSize:13,fontWeight:'500'},
  arrow:{width:9,height:9,borderTopWidth:1.5,borderRightWidth:1.5,borderColor:'#FFFEFA',transform:[{rotate:'45deg'}]},
  darkArrow:{width:8,height:8,borderTopWidth:1.5,borderRightWidth:1.5,borderColor:'#756B5C',transform:[{rotate:'45deg'}],marginRight:5},
  eyebrow:{color:'#756B5C',fontSize:10,fontWeight:'600',letterSpacing:1.3},
  palette:{flexDirection:'row',gap:5},
  swatch:{flex:1,height:43,borderRadius:4,borderWidth:1,borderColor:'#DED6C8'},
  heading:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
  sectionTitle:{color:'#243247',fontSize:20,fontWeight:'600',flexShrink:1},
  linkButton:{minHeight:44,justifyContent:'center',paddingHorizontal:4},
  linkText:{color:'#425D72',fontSize:13,fontWeight:'500'},
  garmentRow:{flexDirection:'row',alignItems:'center',gap:12,padding:10,backgroundColor:'#FFFEFA',borderWidth:1,borderColor:'#E5E1D8',borderRadius:8},
  garmentInfo:{flex:1,minWidth:0,gap:5},
  garmentName:{color:'#243247',fontSize:15,fontWeight:'500'},
  error:{color:'#A33B35',fontSize:14,lineHeight:21},
});
