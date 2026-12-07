import { useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { readNativeAuthCallback } from '../../lib/native-auth';

/** Expo Router owns incoming links, including cold-start callbacks. One
 * exchange per mounted code also prevents duplicate exchanges in StrictMode. */
export default function AuthCallbackScreen(){
  const router=useRouter();
  const params=useLocalSearchParams();
  const parsed=readNativeAuthCallback(params);
  const code=parsed.ok?parsed.code:null;
  const recovery=parsed.ok&&parsed.recovery;
  const exchange=useRef<{code:string;promise:Promise<{ok:boolean;recovery:boolean}>}|null>(null);
  const [failed,setFailed]=useState(false);

  useEffect(()=>{
    let active=true;
    const client=supabase;
    if(!code||!client){setFailed(true);return;}
    setFailed(false);
    if(exchange.current?.code!==code){
      exchange.current={code,promise:(async()=>{
        try{
          const {data,error}=await client.auth.exchangeCodeForSession(code);
          const recoveryFlow='redirectType' in data&&data.redirectType==='recovery';
          return {ok:!error&&Boolean(data.session?.user.email_confirmed_at),recovery:recoveryFlow};
        }catch{return {ok:false,recovery:false};}
      })()};
    }
    void exchange.current.promise.then(result=>{
      if(!active)return;
      if(!result.ok){setFailed(true);return;}
      // Replace the callback route so the code does not remain in navigation history.
      router.replace(recovery||result.recovery?{pathname:'/(tabs)/account',params:{recovery:'1'}}:'/(tabs)/account');
    });
    return()=>{active=false;};
  },[code,recovery,router]);

  return <SafeAreaView style={styles.root}>
    <View style={styles.card}>
      <Text style={styles.title}>{failed?'This link could not be verified.':'Verifying your account'}</Text>
      {failed?<>
        <Text style={styles.body}>The link may have expired or was requested on another device. Return to your account and request a new link on this installation.</Text>
        <Pressable accessibilityRole="button" style={styles.button} onPress={()=>router.replace('/(tabs)/account')}><Text style={styles.buttonText}>Back to account</Text></Pressable>
      </>:<>
        <ActivityIndicator color="#243247" />
        <Text accessibilityLiveRegion="polite" style={styles.body}>Completing your secure sign-in…</Text>
      </>}
    </View>
  </SafeAreaView>;
}

const styles=StyleSheet.create({
  root:{flex:1,justifyContent:'center',padding:24,backgroundColor:'#F7F6F1'},
  card:{gap:18,padding:24,borderWidth:1,borderColor:'#DED9CE',borderRadius:12,backgroundColor:'#FFFEFA'},
  title:{fontSize:25,fontWeight:'500',color:'#243247'},
  body:{fontSize:14,lineHeight:22,color:'#696B64'},
  button:{minHeight:48,padding:14,borderRadius:6,backgroundColor:'#243247',alignItems:'center',justifyContent:'center'},
  buttonText:{color:'#FFFFFF',fontWeight:'600',fontSize:14},
});
