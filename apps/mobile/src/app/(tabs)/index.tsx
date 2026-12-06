import { Image, Pressable, Text, View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import Screen, { styles as shared } from '../../components/Screen';

export default function HomeScreen() {
  const router = useRouter();
  return (
    <Screen
      title="Your personal style"
      subtitle="Build a wardrobe that works together."
    >
      <View style={styles.editorial}>
        <Image source={require('../../../assets/style-editorial.jpg')} style={styles.editorialImage} resizeMode="cover" accessible={false}/>
        <View style={styles.editorialCaption}><Text style={styles.editorialTitle}>The art of personal style</Text><Text style={styles.smallLabel}>SWATCHWELL.</Text></View>
      </View>
      <View style={[shared.card, styles.feature]}>
        <Text style={styles.sectionLabel}>YOUR STYLE PROFILE</Text>
        <Text style={shared.cardTitle}>Discover your colors</Text>
        <Text style={shared.body}>
          Find the color palette that complements your personal style.
        </Text>
        <View style={styles.palette}>
          {['#D6B69A', '#A8A58B', '#6E7C70', '#34495E', '#D4C9B8'].map((color) => (
            <View key={color} style={[styles.swatch, { backgroundColor: color }]} />
          ))}
        </View>
        <Pressable style={styles.cta} accessibilityRole="button" onPress={() => router.navigate('/(tabs)/colors')}><Text style={styles.ctaText}>Explore your colors</Text><View style={styles.arrow}/></Pressable>
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Your wardrobe</Text>
        <Text style={styles.smallLabel}>GET STARTED</Text>
      </View>

      <Pressable style={({pressed})=>[shared.card,pressed && styles.pressed]} accessibilityRole="button" onPress={() => router.navigate('/(tabs)/wardrobe')}>
        <Text style={shared.cardTitle}>Create your wardrobe</Text>
        <Text style={shared.body}>
          Add your clothes and let Swatchwell help you discover new combinations.
        </Text>
      </Pressable>

      <Pressable style={({pressed})=>[shared.card,pressed && styles.pressed]} accessibilityRole="button" onPress={() => router.navigate('/(tabs)/outfits')}>
        <Text style={shared.cardTitle}>Outfit inspiration</Text>
        <Text style={shared.body}>
          Your outfit recommendations will appear here once your wardrobe is ready.
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  editorial:{borderWidth:1,borderColor:'#DED6C8',backgroundColor:'#FFFEFA',borderRadius:10,overflow:'hidden'},
  editorialImage:{width:'100%',aspectRatio:1.25},
  editorialCaption:{padding:14,flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},
  editorialTitle:{color:'#243247',fontSize:15,fontWeight:'500',flexShrink:1},
  pressed:{backgroundColor:'#EEEAE2'},
  feature:{backgroundColor:'#EEE9DF',borderColor:'#DDD5C7',padding:22},
  cta:{backgroundColor:'#243247',minHeight:48,borderRadius:6,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,marginTop:8},
  ctaText:{color:'#FFFEFA',fontSize:14,fontWeight:'600'},
  arrow:{width:9,height:9,borderTopWidth:1.5,borderRightWidth:1.5,borderColor:'#FFFEFA',transform:[{rotate:'45deg'}]},
  sectionLabel: {
    color: '#969184',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.7,
  },
  palette: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 7,
  },
  swatch: {
    flex: 1,
    height: 42,
    borderRadius: 4,
  },
  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    color: '#243B53',
    fontSize: 20,
    fontWeight: '600',
  },
  smallLabel: {
    color: '#969184',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.3,
  },
});
