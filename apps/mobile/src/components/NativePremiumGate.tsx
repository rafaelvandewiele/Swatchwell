import {useCallback,useRef,useState,type ReactNode} from 'react';
import {ActivityIndicator,AppState,Pressable,StyleSheet,Text,View} from 'react-native';
import {useFocusEffect,useRouter} from 'expo-router';
import Screen,{styles as shared} from './Screen';
import {useNativeAccount} from '../lib/native-account';
import {nativePremiumAccess,verifyNativePremium,type PremiumVerification} from '../lib/native-premium';

export default function NativePremiumGate({feature,description,children}:{feature:string;description:string;children:(accountId:string)=>ReactNode}){
  const router=useRouter();
  const {account,status,plan,refreshAccount,isCurrentAccount}=useNativeAccount();
  const id=status==='ready'?account?.id??null:null;
  const [verification,setVerification]=useState<PremiumVerification|null>(null);
  const [retry,setRetry]=useState(0);
  const requestRef=useRef(0);
  useFocusEffect(useCallback(()=>{
    if(!id)return;
    let active=true;
    async function check(initial=false){
      const version=++requestRef.current;
      if(initial)setVerification(null);
      try{
        const result=await verifyNativePremium(id!,()=>active&&requestRef.current===version&&isCurrentAccount(id!));
        if(active&&requestRef.current===version&&isCurrentAccount(id!))setVerification({accountId:id!,access:result.plan.premium?'allowed':'locked'});
      }catch{
        if(active&&requestRef.current===version&&isCurrentAccount(id!))setVerification({accountId:id!,access:'error'});
      }
    }
    void check(true);
    // Keep the account provider's plan current as well. A recheck on return
    // from billing never uses a cached local plan as its only proof.
    void refreshAccount();
    const sub=AppState.addEventListener('change',state=>{if(state==='active')void check();});
    return()=>{active=false;requestRef.current++;sub.remove();};
  },[id,retry,isCurrentAccount,refreshAccount]));

  const access=nativePremiumAccess(status,id,plan,verification);
  if(access==='allowed'&&id)return <View key={id} style={styles.root}>{children(id)}</View>;
  return <Screen eyebrow="Swatchwell Premium" title={feature} subtitle={description}>
    <View style={[shared.card,styles.card]}>
      {access==='checking'?<>
        <ActivityIndicator color="#243247"/><Text accessibilityLiveRegion="polite" style={shared.body}>Checking your account access…</Text>
      </>:access==='signedout'?<>
        <Text style={shared.cardTitle}>Your account comes first.</Text><Text style={shared.body}>Sign in to use Premium features with your existing Swatchwell account.</Text>
        <Pressable accessibilityRole="button" style={styles.primary} onPress={()=>router.navigate('/(tabs)/account')}><Text style={styles.primaryText}>Sign in</Text></Pressable>
      </>:access==='locked'?<>
        <Text style={shared.cardTitle}>Available with Premium</Text>
        <Text style={shared.body}>This feature is included in Swatchwell Premium. If you already have access, sign in with that account or refresh your plan.</Text>
        <Pressable accessibilityRole="button" style={styles.primary} onPress={()=>router.navigate('/(tabs)/account')}><Text style={styles.primaryText}>View account</Text></Pressable>
        <Pressable accessibilityRole="button" style={styles.secondary} onPress={()=>setRetry(value=>value+1)}><Text style={styles.secondaryText}>Refresh access</Text></Pressable>
      </>:<>
        <Text style={shared.cardTitle}>Account access unavailable</Text>
        <Text accessibilityRole="alert" style={shared.body}>We could not verify your plan. Your existing account and subscription have not been changed.</Text>
        <Pressable accessibilityRole="button" style={styles.primary} onPress={()=>{void refreshAccount();setRetry(value=>value+1);}}><Text style={styles.primaryText}>Try again</Text></Pressable>
      </>}
    </View>
  </Screen>;
}
const styles=StyleSheet.create({
  root:{flex:1},
  card:{padding:22,backgroundColor:'#EEE9DF',borderColor:'#DDD5C7',gap:15},
  primary:{minHeight:48,padding:12,alignItems:'center',justifyContent:'center',backgroundColor:'#243247',borderRadius:6},
  primaryText:{color:'#FFFFFF',fontSize:14,fontWeight:'600',textAlign:'center'},
  secondary:{minHeight:44,padding:10,alignItems:'center',justifyContent:'center',borderRadius:6,borderWidth:1,borderColor:'#D2C9BC'},
  secondaryText:{color:'#243247',fontSize:14,fontWeight:'500',textAlign:'center'},
});
