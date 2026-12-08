import { useCallback, useEffect, useRef, useState } from 'react';
import { verifiedAccountToken } from '@swatchwell/shared';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { ActivityIndicator, Alert, Linking, KeyboardAvoidingView, Platform, ScrollView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../../lib/supabase';
import { useNativeAccount } from '../../lib/native-account';
import { nativeAuthCallbackUrl, PRIMARY_WEBSITE } from '../../lib/native-auth';

type Mode = 'login'|'register'|'forgot'|'update'|'account';
const titles:Record<Mode,string>={login:'Welcome back',register:'Create your account',forgot:'Reset your password',update:'New password',account:'Your account'};

function authMessage(error:unknown):string{
  const code=error&&typeof error==='object'&&'code' in error?error.code:undefined;
  switch(code){
    case 'invalid_credentials':return 'Check your email address and password.';
    case 'email_not_confirmed':return 'Verify your email address before signing in.';
    case 'weak_password':return 'Choose a stronger password.';
    case 'same_password':return 'Choose a different password.';
    case 'over_email_send_rate_limit':case 'over_request_rate_limit':return 'Too many requests. Try again later.';
    case 'user_already_exists':case 'email_exists':return 'An account may already exist. Sign in or reset your password.';
    default:return 'The request could not be completed. Check your connection and try again.';
  }
}

export default function AccountScreen(){
  const router=useRouter();
  const {recovery}=useLocalSearchParams<{recovery?:string}>();
  const {account,plan,status,refreshAccount,isCurrentAccount}=useNativeAccount();
  const [mode,setMode]=useState<Mode>('login');
  const [firstName,setFirstName]=useState('');
  const [lastName,setLastName]=useState('');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [accepted,setAccepted]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const operation=useRef(false);
  const mounted=useRef(false);
  const epoch=useRef(0);
  const accountId=account?.id??null;
  const accountReady=status==='ready'&&Boolean(account);

  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;epoch.current++;operation.current=false;};},[]);
  useEffect(()=>{
    epoch.current++;operation.current=false;setBusy(false);setPassword('');setError('');
    if(accountId){
      setMode(recovery==='1'?'update':'account');
      setMessage(recovery==='1'?'Choose a new password for your account.':'');
    }else{
      setMode('login');setMessage('');
    }
  },[accountId,recovery]);
  useFocusEffect(useCallback(()=>{void refreshAccount();},[refreshAccount]));

  function changeMode(next:Mode){
    if(operation.current)return;
    setError('');setMessage('');setPassword('');setAccepted(false);
    setMode(next);
    if(recovery==='1'&&next!=='update')router.replace('/(tabs)/account');
  }

  async function submit(){
    const client=supabase;
    if(!client||operation.current)return;
    if((mode==='register'||mode==='forgot')&&(Constants.appOwnership==='expo'||Platform.OS==='web')){setError('Email links require an installed native build. Use the Swatchwell website for registration or password recovery in this preview.');return;}
    if(mode!=='update'&&!/^\S+@\S+\.\S+$/.test(email.trim())){setError('Enter a valid email address.');return;}
    if(mode==='register'&&(!firstName.trim()||!lastName.trim())){setError('Enter both your first name and surname.');return;}
    if(mode==='register'&&!accepted){setError('Please accept the terms and acknowledge the privacy policy.');return;}
    if((mode==='register'||mode==='update')&&password.length<8){setError('Use at least eight characters.');return;}
    if(mode==='login'&&!password){setError('Enter your password.');return;}
    if(mode==='update'&&(!accountReady||!accountId)){setError('Your account could not be verified. Sign in again.');return;}
    const attempt=++epoch.current;
    const current=()=>mounted.current&&epoch.current===attempt;
    operation.current=true;setBusy(true);setError('');setMessage('');
    try{
      if(mode==='register'){
        const {error:authError}=await client.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:nativeAuthCallbackUrl(),data:{first_name:firstName.trim(),last_name:lastName.trim(),full_name:firstName.trim()+' '+lastName.trim(),name:firstName.trim()+' '+lastName.trim(),preferred_language:'en'}}});
        if(authError)throw authError;
        if(current()){setPassword('');setMessage('Check your email to verify your account on this installation.');}
      }else if(mode==='login'){
        const {data,error:authError}=await client.auth.signInWithPassword({email:email.trim(),password});
        if(authError)throw authError;
        if(!data.user.email_confirmed_at){await client.auth.signOut({scope:'local'});if(current())setError('Verify your email address before signing in.');return;}
        if(current()){setPassword('');await refreshAccount();}
      }else if(mode==='forgot'){
        const {error:authError}=await client.auth.resetPasswordForEmail(email.trim(),{redirectTo:nativeAuthCallbackUrl(true)});
        if(authError)throw authError;
        if(current())setMessage('If the account exists, a reset link has been sent. Open it on this installation.');
      }else if(mode==='update'&&accountId){
        const {data:{user},error:authError}=await client.auth.getUser();
        if(authError||user?.id!==accountId||!user.email_confirmed_at||!current()||!isCurrentAccount(accountId))throw new Error('Account changed');
        const {error:updateError}=await client.auth.updateUser({password});
        if(updateError)throw updateError;
        if(current()&&isCurrentAccount(accountId)){
          setPassword('');setMode('account');setMessage('Your password has been updated.');
          if(recovery==='1')router.replace('/(tabs)/account');
        }
      }
    }catch(e){if(current())setError(authMessage(e));}
    finally{if(current()){operation.current=false;setBusy(false);}}
  }

  async function signOut(){
    if(!supabase||operation.current)return;
    const attempt=++epoch.current;operation.current=true;setBusy(true);setError('');setMessage('');
    try{
      const {error:authError}=await supabase.auth.signOut({scope:'local'});
      if(authError)throw authError;
      if(mounted.current&&epoch.current===attempt){setPassword('');setMode('login');}
    }catch{if(mounted.current&&epoch.current===attempt)setError('Could not sign out. Try again.');}
    finally{if(mounted.current&&epoch.current===attempt){operation.current=false;setBusy(false);}}
  }

  async function requestDeletion(id:string){
    const client=supabase;
    if(!client||operation.current||!isCurrentAccount(id))return;
    const attempt=++epoch.current;operation.current=true;setBusy(true);setError('');setMessage('');
    const current=()=>mounted.current&&epoch.current===attempt&&isCurrentAccount(id);
    try{
      const token=await verifiedAccountToken(client.auth,id,current);
      const {data,error:invokeError}=await client.functions.invoke('account-deletion',{body:{action:'request',expectedUserId:id},headers:{Authorization:'Bearer '+token}});
      if(invokeError||data?.success!==true)throw invokeError??new Error('Request failed');
      if(current())setMessage('Check your email to confirm account deletion. Nothing has been deleted yet.');
    }catch{if(current())setError('Could not send the confirmation email. Try again later.');}
    finally{if(current()){operation.current=false;setBusy(false);}}
  }

  function confirmDeletion(){
    if(!accountId||!accountReady||operation.current)return;
    Alert.alert('Request account deletion?','We will send a confirmation link to your account email. Requesting this email does not cancel billing. The subsequent confirmation requests permanent account deletion and termination of any verified recurring subscription. Statutory withdrawal and refund rights remain unaffected.',[
      {text:'Cancel',style:'cancel'},
      {text:'Send confirmation email',style:'destructive',onPress:()=>void requestDeletion(accountId)},
    ]);
  }

  async function openPolicy(path:'/privacy'|'/terms'){
    try{await Linking.openURL(PRIMARY_WEBSITE+path);}catch{if(mounted.current)setError('Could not open this page.');}
  }

  const signedIn=Boolean(account)&&mode==='account';
  const unavailable=status==='error';
  return <KeyboardAvoidingView style={styles.background} behavior={Platform.OS==='ios'?'padding':undefined}>
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <Text style={styles.eyebrow}>SWATCHWELL ACCOUNT</Text>
      <Text accessibilityRole="header" style={styles.title}>{titles[mode]}</Text>
      <Text style={styles.subtitle}>One account for your wardrobe, colour profile and favourite outfits.</Text>
      {status==='unconfigured'?<View style={styles.card}><Text style={styles.body}>Account storage is not configured in this build.</Text></View>:
      status==='loading'&&!account?<View style={styles.card}><ActivityIndicator color="#243247"/><Text style={styles.body}>Verifying your account…</Text></View>:
      unavailable&&!account?<View style={styles.card}><Text style={styles.error}>Your account could not be verified.</Text><Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={()=>void refreshAccount()}><Text style={styles.secondaryText}>Retry</Text></Pressable></View>:
      signedIn?<View style={styles.card}>
        <Text style={styles.label}>SIGNED IN AS</Text><Text selectable style={styles.email}>{account?.email}</Text>
        <View style={styles.separator}/>
        <Text style={styles.label}>YOUR PLAN</Text><Text style={styles.plan}>{plan?plan.premium?'Premium':'Free':'Unavailable'}</Text>
        {plan?.role==='admin'?<Text style={styles.success}>Administrator access is active.</Text>:<Text style={styles.body}>Your existing plan follows your account. Purchasing subscriptions is not available in this app.</Text>}
        {(!plan||unavailable)&&<Pressable accessibilityRole="button" style={styles.secondaryButton} disabled={busy} onPress={()=>void refreshAccount()}><Text style={styles.secondaryText}>Refresh account</Text></Pressable>}
        <Pressable accessibilityRole="button" style={styles.primaryButton} disabled={busy||!accountReady} onPress={()=>changeMode('update')}><Text style={styles.primaryText}>Change password</Text></Pressable>
        <Pressable accessibilityRole="button" style={styles.secondaryButton} disabled={busy} onPress={()=>void signOut()}><Text style={styles.secondaryText}>Sign out</Text></Pressable>
        <View style={styles.separator}/>
        <Text style={styles.label}>ACCOUNT AND DATA</Text>
        <Text style={styles.body}>Request an email to confirm permanent deletion of your account and associated personal data.</Text>
        <Pressable accessibilityRole="button" style={styles.dangerButton} disabled={busy||!accountReady} onPress={confirmDeletion}><Text style={styles.dangerText}>Request account deletion</Text></Pressable>
      </View>:<View style={styles.card}>
        {mode==='login'&&<Text style={styles.body}>Use the same account you already use on swatchwell.app or swatchwell.veyca.dev.</Text>}
        {(mode==='register'||mode==='forgot')&&<Text style={styles.body}>Email links open the installed Swatchwell app. If you are using Expo Go, complete registration or password recovery on the website instead.</Text>}
        {mode==='register'&&<>
          <Text style={styles.label}>FIRST NAME</Text><TextInput accessibilityLabel="First name" style={styles.input} value={firstName} onChangeText={setFirstName} autoCapitalize="words" autoComplete="given-name" editable={!busy}/>
          <Text style={styles.label}>SURNAME</Text><TextInput accessibilityLabel="Surname" style={styles.input} value={lastName} onChangeText={setLastName} autoCapitalize="words" autoComplete="family-name" editable={!busy}/>
        </>}
        {mode!=='update'&&<>
          <Text style={styles.label}>EMAIL ADDRESS</Text><TextInput accessibilityLabel="Email address" style={styles.input} value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor="#8B887D" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" editable={!busy}/>
        </>}
        {mode!=='forgot'&&<>
          <Text style={styles.label}>{mode==='update'?'NEW PASSWORD':'PASSWORD'}</Text><TextInput accessibilityLabel={mode==='update'?'New password':'Password'} style={styles.input} value={password} onChangeText={setPassword} placeholder={mode==='login'?'Your password':'At least 8 characters'} placeholderTextColor="#8B887D" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete={mode==='login'?'current-password':'new-password'} editable={!busy}/>
        </>}
        {mode==='register'&&<Pressable accessibilityRole="checkbox" accessibilityState={{checked:accepted,disabled:busy}} disabled={busy} style={styles.consent} onPress={()=>setAccepted(value=>!value)}>
          <View style={[styles.checkbox,accepted&&styles.checked]}>{accepted&&<Text style={styles.checkmark}>✓</Text>}</View><Text style={styles.consentText}>I accept the terms and acknowledge the privacy policy.</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" style={[styles.primaryButton,(busy||(mode==='update'&&!accountReady))&&styles.disabled]} disabled={busy||(mode==='update'&&!accountReady)} onPress={()=>void submit()}>
          {busy?<ActivityIndicator color="#FFFFFF"/>:<Text style={styles.primaryText}>{mode==='register'?'Create account':mode==='forgot'?'Send reset link':mode==='update'?'Update password':'Sign in'}</Text>}
        </Pressable>
        <View style={styles.links}>
          {mode==='update'&&account?<Pressable accessibilityRole="button" disabled={busy} onPress={()=>changeMode('account')} style={styles.linkButton}><Text style={styles.link}>Back to account</Text></Pressable>:<>
            {mode!=='login'&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>changeMode('login')} style={styles.linkButton}><Text style={styles.link}>Sign in</Text></Pressable>}
            {mode!=='register'&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>changeMode('register')} style={styles.linkButton}><Text style={styles.link}>Create account</Text></Pressable>}
            {mode!=='forgot'&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>changeMode('forgot')} style={styles.linkButton}><Text style={styles.link}>Forgot password?</Text></Pressable>}
          </>}
        </View>
      </View>}
      {error!==''&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {message!==''&&<Text accessibilityLiveRegion="polite" style={styles.success}>{message}</Text>}
      <View style={styles.links}>
        <Pressable accessibilityRole="link" style={styles.linkButton} onPress={()=>void openPolicy('/privacy')}><Text style={styles.link}>Privacy policy</Text></Pressable>
        <Pressable accessibilityRole="link" style={styles.linkButton} onPress={()=>void openPolicy('/terms')}><Text style={styles.link}>Terms and conditions</Text></Pressable>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const styles=StyleSheet.create({
  background:{flex:1,backgroundColor:'#F7F6F1'},
  container:{flexGrow:1,width:'100%',maxWidth:680,alignSelf:'center',paddingHorizontal:20,paddingTop:28,paddingBottom:36,gap:12},
  eyebrow:{color:'#756B5C',fontSize:11,fontWeight:'600',letterSpacing:1.6},
  title:{color:'#243247',fontSize:36,fontFamily:Platform.select({ios:'Georgia',android:'serif',default:'Georgia'}),fontWeight:'400',letterSpacing:-1.2},
  subtitle:{color:'#696B64',fontSize:15,lineHeight:23,marginBottom:8},
  card:{backgroundColor:'#FFFEFA',borderRadius:10,padding:20,borderWidth:1,borderColor:'#E5E1D8',gap:13},
  label:{color:'#756B5C',fontSize:11,fontWeight:'600',letterSpacing:1.1},
  input:{minHeight:50,borderWidth:1,borderColor:'#DED9CE',borderRadius:7,paddingHorizontal:13,paddingVertical:12,color:'#243247',fontSize:16},
  email:{color:'#243247',fontSize:15,fontWeight:'500'},
  body:{color:'#696B64',fontSize:14,lineHeight:21},
  plan:{color:'#243247',fontSize:24,fontWeight:'500'},
  separator:{height:1,backgroundColor:'#E5E1D8',marginVertical:5},
  primaryButton:{backgroundColor:'#243247',minHeight:48,borderRadius:7,padding:14,alignItems:'center',justifyContent:'center'},
  primaryText:{color:'#FFFFFF',fontSize:14,fontWeight:'600',textAlign:'center'},
  secondaryButton:{borderWidth:1,borderColor:'#DED9CE',minHeight:48,borderRadius:7,padding:13,alignItems:'center',justifyContent:'center'},
  secondaryText:{color:'#243247',fontSize:14,fontWeight:'500',textAlign:'center'},
  dangerButton:{borderWidth:1,borderColor:'#CFA8A1',minHeight:48,borderRadius:7,padding:13,alignItems:'center',justifyContent:'center'},
  dangerText:{color:'#A33B35',fontSize:14,fontWeight:'500',textAlign:'center'},
  links:{flexDirection:'row',flexWrap:'wrap',gap:4},
  linkButton:{minHeight:44,justifyContent:'center',paddingHorizontal:8},
  link:{color:'#425D72',fontSize:13,textDecorationLine:'underline'},
  error:{color:'#A33B35',fontSize:14,lineHeight:21},
  success:{color:'#47634D',fontSize:14,lineHeight:21},
  disabled:{opacity:.55},
  consent:{flexDirection:'row',gap:10,alignItems:'center',minHeight:44},
  checkbox:{width:24,height:24,borderWidth:1,borderColor:'#B9B0A1',borderRadius:4,alignItems:'center',justifyContent:'center'},
  checked:{backgroundColor:'#243247',borderColor:'#243247'},
  checkmark:{color:'#FFFFFF',fontSize:15},
  consentText:{flex:1,color:'#696B64',fontSize:13,lineHeight:20},
});
