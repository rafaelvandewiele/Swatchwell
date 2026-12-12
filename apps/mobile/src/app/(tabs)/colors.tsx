import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {useRouter} from 'expo-router';

import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  analyzeSeasonalProfile,
  getSubSeasonalPalette,
  getPaletteReviewOptions, withPreferredPalette,
  COLOUR_CLARITY_SWATCHES,
  GUIDED_SEASONAL_QUESTIONS as SEASONAL_QUESTIONS,
  guidedProfile, guidedAnswer, withGuidedAnswer, GUIDED_COMPARISON_INSTRUCTIONS, GUIDED_SCREEN_NOTE, getSubSeasonLabel,
  type SeasonalProfile,
  type SubSeason,
  type SeasonalAnalysisResult,
} from '@swatchwell/color-engine';

import Screen, { styles as shared } from '../../components/Screen';
import { supabase } from '../../lib/supabase';
import { useNativeStyleRefresh } from '../../lib/use-native-style-refresh';
import { readColourSnapshot, saveNativeColourChange, ColourSyncConflict, type ColourSnapshot } from '../../lib/native-colour-sync';
import { readNativeColourAnalysis } from '../../lib/native-style-data';

interface StoredColorProfile {
  profile: SeasonalProfile;
  analysis: SeasonalAnalysisResult;
  updatedAt: string;
}

const INITIAL_PROFILE: SeasonalProfile = {
  undertone: 'uncertain',
  value: 'uncertain',
  chroma: 'uncertain',
  contrast: 'uncertain',
  comparisons: {},
  assessmentVersion: 3,
};

function createStoredProfile(
  profile: SeasonalProfile,
): StoredColorProfile {
  return {
    profile,
    analysis: analyzeSeasonalProfile(profile),
    updatedAt: new Date().toISOString(),
  };
}

function readStoredProfile(value: unknown): StoredColorProfile | null {
  if (!value || typeof value !== 'object') return null;

  const candidate = value as Record<string, unknown>;
  const profile = candidate.profile;

  if (!readNativeColourAnalysis(value)) return null;

  try {
    const restored = createStoredProfile(profile as SeasonalProfile);

    return {
      ...restored,
      updatedAt:
        typeof candidate.updatedAt === 'string'
          ? candidate.updatedAt
          : restored.updatedAt,
    };
  } catch {
    return null;
  }
}

export default function ColorsScreen() {
  const router=useRouter();
  const loadVersion = useRef(0);
  const baseline = useRef<ColourSnapshot | null>(null);
  const owner=useRef<string|null>(null),saveBusy=useRef(false),dirtyRef=useRef(false);
  const [dirty,setDirty]=useState(false);
  const [ready,setReady]=useState(false);
  function setDraftDirty(value:boolean){dirtyRef.current=value;setDirty(value);}

  const [profile, setProfile] = useState<SeasonalProfile>(INITIAL_PROFILE);
  const [storedProfile, setStoredProfile] =
    useState<StoredColorProfile | null>(null);

  const [step, setStep] = useState(0);
  const [reviewOpen,setReviewOpen]=useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const currentQuestion = SEASONAL_QUESTIONS[Math.min(step,SEASONAL_QUESTIONS.length-1)];

  const result = useMemo(
    () => storedProfile?.analysis ?? null,
    [storedProfile],
  );

  const palette = useMemo(
    () =>
      result
        ? getSubSeasonalPalette(result.subSeason)
        : null,
    [result],
  );

  const loadData = useCallback(async () => {
    if(saveBusy.current||dirtyRef.current)return;
    setReviewOpen(false);
    const client = supabase;
    const version = ++loadVersion.current;
    baseline.current=null;
    const isCurrent = () => version === loadVersion.current;

    if (!client) {
      setError('Supabase is not configured.');
      setUserId(null);
      setStoredProfile(null);
      setProfile(INITIAL_PROFILE);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);setReady(false);

      const {data:sessionData,error:sessionError}=await client.auth.getSession();
      if(sessionError)throw sessionError;
      const {data:{user},error:authError}=sessionData.session?await client.auth.getUser():{data:{user:null},error:null};

      if (authError) throw authError;
      if (!isCurrent()) return;

      const id=user?.email_confirmed_at?user.id:null;
      if(owner.current!==id){owner.current=id;setStoredProfile(null);setProfile(INITIAL_PROFILE);setStep(0);}
      setUserId(id);

      if (!user||!id) {
        setStoredProfile(null);
        setProfile(INITIAL_PROFILE);
        setStep(0);
        setError('Sign in to create and save your personal colour profile.');
        return;
      }

      const { data, error: dataError } = await client
        .from('user_style_data')
        .select('user_id,color_profile,updated_at')
        .eq('user_id', user.id)
        .maybeSingle();

      if (dataError) throw dataError;
      if (!isCurrent()) return;

      const {
        data: { user: latestUser },
        error: latestAuthError,
      } = await client.auth.getUser();

      if (latestAuthError) throw latestAuthError;
      if (!isCurrent() || latestUser?.id !== user.id || !latestUser.email_confirmed_at || owner.current!==id) return;

      const snapshot=readColourSnapshot(user.id,data);
      const restored = readStoredProfile(snapshot.value);
      baseline.current=snapshot;

      setStoredProfile(restored);
      setProfile(restored?.profile ?? INITIAL_PROFILE);
      setStep(0);setReady(true);
      setError('');
    } catch {
      if (isCurrent()) {
        setError('Your colour profile could not be loaded. Please try again.');
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  useEffect(()=>{
    let active=true;
    let timer:ReturnType<typeof setTimeout>|undefined;
    void loadData();
    const auth=supabase?.auth.onAuthStateChange((_event,session)=>{
      if(!active)return;
      const id=session?.user.email_confirmed_at?session.user.id:null;
      if(id===owner.current)return;
      owner.current=id;loadVersion.current++;baseline.current=null;saveBusy.current=false;setDraftDirty(false);
      setReady(false);setSaving(false);setUserId(id);setStoredProfile(null);setProfile(INITIAL_PROFILE);setStep(0);setReviewOpen(false);setLoading(Boolean(id));setError('');
      if(timer!==undefined)clearTimeout(timer);
      if(id)timer=setTimeout(()=>{if(active)void loadData();},0);
    });
    return()=>{active=false;owner.current=null;baseline.current=null;loadVersion.current++;if(timer!==undefined)clearTimeout(timer);auth?.data.subscription.unsubscribe();};
  },[loadData]);

  useNativeStyleRefresh(userId,loadData,loading||saving||dirty);


  function updateAnswer(value: string) {
    if(saveBusy.current||loading||!ready||!baseline.current)return;
    setDraftDirty(true);
    setProfile(current=>withGuidedAnswer(current,currentQuestion.key,value));

    setStoredProfile(null);
    setError('');
  }

  async function changeProfile(next:StoredColorProfile|null, expected:ColourSnapshot, version:number) {
    const id=expected.owner;
    const current=()=>version===loadVersion.current&&owner.current===id&&baseline.current===expected;
    if(!current()||saveBusy.current||loading||!ready)return;
    saveBusy.current=true;
    setSaving(true);
    setError('');
    try {
      const confirmed=await saveNativeColourChange(id,expected,next,current);
      if(!current())return;
      baseline.current=confirmed;
      setStoredProfile(next);
      setDraftDirty(false);setReviewOpen(false);
      setProfile(next?.profile??INITIAL_PROFILE);setStep(0);
      Alert.alert(next?'Profile saved':'Profile reset',next?'Your colour profile is now saved to your account.':'You can complete the questionnaire again.');
    }catch(error){
      if(current())setError(error instanceof ColourSyncConflict
        ?'Your colour profile or account data changed on another device. Your answers are still here. Reload the latest profile before replacing it.'
        :'The change could not be confirmed. Reload the latest profile to check whether it was applied before trying again.');
    }finally{
      if(version===loadVersion.current&&owner.current===id){saveBusy.current=false;setSaving(false);}
    }
  }

  async function saveProfile(choice:SubSeason|null){
    const expected=baseline.current;
    if(!expected||expected.owner!==userId||!dirtyRef.current&&storedProfile!==null)return;
    await changeProfile(createStoredProfile(withPreferredPalette(profile,choice)),expected,loadVersion.current);
  }

  function confirmReset(){
    const expected=baseline.current;
    const version=loadVersion.current;
    if(!expected||expected.owner!==userId||!ready||loading||saveBusy.current)return;
    Alert.alert('Reset colour profile?','Your saved seasonal profile will be removed from your account.',[
      {text:'Cancel',style:'cancel'},
      {text:'Reset',style:'destructive',onPress:()=>void changeProfile(null,expected,version)},
    ]);
  }

  function confirmDiscard(){
    const expected=baseline.current;
    const version=loadVersion.current;
    const id=userId;
    if(!dirtyRef.current||saveBusy.current||!id)return;
    Alert.alert('Discard unsaved answers?','Your current answers will be discarded and the latest saved profile will be loaded.',[
      {text:'Keep editing',style:'cancel'},
      {text:'Reload profile',style:'destructive',onPress:()=>{
        if(owner.current!==id||baseline.current!==expected||version!==loadVersion.current||saveBusy.current)return;
        setDraftDirty(false);void loadData();
      }},
    ]);
  }

  if (loading&&!storedProfile) {
    return (
      <Screen
        eyebrow="PERSONAL COLOUR ANALYSIS"
        title="Your colours"
        subtitle="Loading your account colour profile."
      >
        <View style={styles.loading}>
          <ActivityIndicator color="#243B53" size="large" />
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      eyebrow="PERSONAL COLOUR ANALYSIS"
      title="Your colours"
      subtitle="Understand your colour characteristics and explore your seasonal palette."
    >
      {error&&!dirty&&userId&&<Pressable style={styles.secondaryButton} disabled={saving} onPress={()=>void loadData()}><Text style={styles.secondaryButtonText}>Reload colour profile</Text></Pressable>}
      {!userId ? (
        <View style={shared.card}>
          <Text style={shared.cardTitle}>Account required</Text>
          <Text style={shared.body}>
            Sign in to create and save a personal colour profile.
          </Text>
          <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={()=>router.navigate('/(tabs)/account')}><Text style={styles.primaryButtonText}>Sign in</Text></Pressable>
        </View>
      ) : (storedProfile&&result&&reviewOpen)||(!storedProfile&&step===SEASONAL_QUESTIONS.length) ? (
        <>
          <NativePaletteReview profile={profile} saving={saving} disabled={!ready||loading}
            backLabel={storedProfile?"Cancel":"Back"}
            onBack={()=>{if(storedProfile){setReviewOpen(false);setDraftDirty(false);}else setStep(SEASONAL_QUESTIONS.length-1);}}
            onSave={choice=>void saveProfile(choice)}/>
          {dirty&&<Pressable style={styles.secondaryButton} disabled={saving} onPress={confirmDiscard}><Text style={styles.secondaryButtonText}>Discard unsaved changes and reload</Text></Pressable>}
        </>
      ) : storedProfile && result && palette ? (
        <>
          <View style={shared.card}>
            <Text style={styles.eyebrow}>YOUR CURRENT PROFILE</Text>
            <Text style={styles.seasonTitle}>{palette.label}</Text>
            <Text style={shared.body}>
              {result.selection ? "Your selected styling palette · Automatic recommendation: "+getSubSeasonLabel(result.selection.recommendedSubSeason)
                : result.season.charAt(0).toUpperCase()+result.season.slice(1)+" · "+result.confidence+" confidence"}
            </Text>
            <Text style={shared.body}>
              {result.status === 'needs_review'
                ? 'There was limited information available. Use this palette as a starting point.'
                : 'Your answers have been matched with the closest seasonal profile.'}
            </Text>

            {result.evidence ? <>
              <Text style={shared.body}>{"Answers with usable evidence:"} {result.evidence.answered}/{result.evidence.total}</Text>
              {result.evidence.conflicting&&<Text style={shared.body}>{"Some of your answers contradict one another. Repeat the comparisons in consistent lighting."}</Text>}
              {!result.selection&&result.evidence.temperatureAmbiguous&&<Text style={shared.body}>Your answers do not clearly distinguish warm from cool colours. Compare both temperature families before choosing a palette.</Text>}
              {!result.selection&&result.evidence.alternative&&<Text style={shared.body}>{"Also compare:"} {getSubSeasonLabel(result.evidence.alternative)}</Text>}
            </> : <Text style={shared.body}>{"This profile uses the earlier four-question analysis. Edit your profile to try the expanded assessment."}</Text>}
            <Pressable style={styles.secondaryButton} disabled={saving||!ready}
              onPress={()=>{if(saveBusy.current||!baseline.current)return;setDraftDirty(true);setReviewOpen(true);}}>
              <Text style={styles.secondaryButtonText}>This palette does not suit me</Text>
            </Pressable>
            <Pressable
              style={styles.secondaryButton}
              disabled={saving||!ready}
              onPress={() => {
                if(saveBusy.current||!baseline.current)return;
                setDraftDirty(true);
                setProfile(guidedProfile);
                setStoredProfile(null);
                setStep(0);
              }}
            >
              <Text style={styles.secondaryButtonText}>Edit answers</Text>
            </Pressable>

            <Pressable
              style={styles.resetButton}
              disabled={saving||!ready}
              onPress={confirmReset}
            >
              <Text style={styles.resetButtonText}>Reset profile</Text>
            </Pressable>
          </View>

          <View style={shared.card}>
            <Text style={shared.cardTitle}>Your seasonal palette</Text>
            <Text style={shared.body}>
              Explore the colours associated with {palette.label}.
            </Text>

            {palette.colors.map((color) => (
              <View key={color.hex} style={styles.colorRow}>
                <View
                  style={[
                    styles.swatch,
                    { backgroundColor: color.hex },
                  ]}
                />
                <View style={styles.colorDetails}>
                  <Text style={styles.colorName}>{color.name}</Text>
                  <Text style={styles.hex}>{color.hex}</Text>
                </View>
                <Text style={styles.category}>
                  {color.category}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <>
          <View style={shared.card}>
            <Text style={styles.eyebrow}>PERSONAL COLOUR CHARACTERISTICS</Text>
            <Text style={shared.cardTitle}>
              {currentQuestion.title}
            </Text>
            <Text style={shared.body}>
              {currentQuestion.description}
            </Text>

            {step===0&&<Text style={shared.body}>{GUIDED_COMPARISON_INSTRUCTIONS}</Text>}
            {currentQuestion.comparison&&<>
              <View style={styles.clarityComparison}>
                {[currentQuestion.comparison.first,currentQuestion.comparison.second].map((group,index)=><View key={group.label} style={styles.clarityGroup}>
                  <View style={styles.claritySwatches}>{group.colours.map(colour=><View key={colour} style={[styles.claritySwatch,{backgroundColor:colour,height:72}]}/>)}</View>
                  <Text style={styles.clarityLabel}>{index+1}. {group.label}</Text>
                </View>)}
              </View>
              <Text style={shared.body}>{GUIDED_SCREEN_NOTE}</Text>
            </>}
            {currentQuestion.key === 'chroma' ? (
              <View style={styles.clarityComparison}>
                {[
                  { label: 'Soft', colours: COLOUR_CLARITY_SWATCHES.soft },
                  { label: 'Clear', colours: COLOUR_CLARITY_SWATCHES.clear },
                ].map((group) => (
                  <View key={group.label} style={styles.clarityGroup}>
                    <Text style={styles.clarityLabel}>{group.label}</Text>
                    <View style={styles.claritySwatches}>
                      {group.colours.map((colour) => (
                        <View key={colour} accessible accessibilityLabel={group.label + ' colour example'} style={[styles.claritySwatch, { backgroundColor: colour }]} />
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${((step + 1) / SEASONAL_QUESTIONS.length) * 100}%`,
                  },
                ]}
              />
            </View>

            <Text style={styles.progressLabel}>
              STEP {step + 1} OF {SEASONAL_QUESTIONS.length}
            </Text>

            {currentQuestion.options.map((option) => {
              const selected =
                guidedAnswer(profile,currentQuestion.key) === option.value;

              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{checked:selected}}
                  onPress={() => updateAnswer(option.value)}
                  disabled={saving||loading||!ready}
                  style={[
                    styles.option,
                    selected && styles.optionSelected,
                  ]}
                >
                  <View style={styles.optionHeader}>
                    <Text
                      style={[
                        styles.optionTitle,
                        selected && styles.optionTitleSelected,
                      ]}
                    >
                      {option.label}
                    </Text>
                    <View
                      style={[
                        styles.radio,
                        selected && styles.radioSelected,
                      ]}
                    >
                      {selected ? <View style={styles.radioDot} /> : null}
                    </View>
                  </View>
                  {option.detail?<Text style={styles.optionDetail}>{option.detail}</Text>:null}
                </Pressable>
              );
            })}

            <View style={styles.navigation}>
              {step > 0 ? (
                <Pressable
                  style={styles.secondaryButton}
                  onPress={() => setStep((current) => current - 1)}
                  disabled={saving}
                >
                  <Text style={styles.secondaryButtonText}>Back</Text>
                </Pressable>
              ) : (
                <View />
              )}

              <Pressable style={styles.primaryButton}
                onPress={()=>{if(saveBusy.current||!ready||!baseline.current)return;setDraftDirty(true);setStep(current=>Math.min(current+1,SEASONAL_QUESTIONS.length));}}
                disabled={saving||loading||!ready}>
                <Text style={styles.primaryButtonText}>Continue</Text>
              </Pressable>
            </View>
            {dirty&&<Pressable style={styles.secondaryButton} disabled={saving} onPress={confirmDiscard}><Text style={styles.secondaryButtonText}>Discard unsaved changes and reload</Text></Pressable>}
          </View>

          <Text style={styles.disclaimer}>
            This twelve-profile seasonal system is an experimental styling
            guide, not a scientific assessment or a definitive determination
            of personal colour suitability. If you are unsure about an answer,
            you can select Not sure.
          </Text>
        </>
      )}

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}
    </Screen>
  );
}

function NativePaletteReview({profile,saving,disabled,backLabel,onBack,onSave}:{
  profile:SeasonalProfile;saving:boolean;disabled:boolean;backLabel:string;
  onBack:()=>void;onSave:(choice:SubSeason|null)=>void;
}){
  const [choice,setChoice]=useState<SubSeason|null>(profile.preferredSubSeason??null);
  const {automatic,palettes}=getPaletteReviewOptions(profile);
  const blocked=saving||disabled;
  return <View style={shared.card}>
    <Text style={styles.eyebrow}>REVIEW YOUR COLOURS</Text>
    <Text style={shared.cardTitle}>Compare your colour palettes</Text>
    <Text style={shared.body}>Automatic recommendation: {getSubSeasonLabel(automatic.subSeason)} · {automatic.confidence} confidence</Text>
    {automatic.status==="needs_review"&&<Text style={shared.body}>This is a provisional recommendation. Compare the palettes in daylight before relying on it.</Text>}
    {automatic.evidence?.temperatureAmbiguous&&<Text style={shared.body}>Your answers do not clearly distinguish warm from cool colours. Compare both temperature families before choosing a palette.</Text>}
    <Text style={shared.body}>Compare the clothes you actually wear near your face. Choose a palette that suits you or keep the automatic recommendation. Your answers are not changed.</Text>
    <Pressable accessibilityRole="radio" accessibilityState={{checked:choice===null,disabled:blocked}}
      style={[styles.option,choice===null&&styles.optionSelected]} disabled={blocked} onPress={()=>setChoice(null)}>
      <Text style={styles.optionTitle}>Use automatic recommendation</Text>
    </Pressable>
    <View style={styles.reviewGrid}>
      {palettes.map(palette=><Pressable key={palette.subSeason} accessibilityRole="radio"
        accessibilityState={{checked:choice===palette.subSeason,disabled:blocked}}
        style={[styles.reviewCard,choice===palette.subSeason&&styles.optionSelected]} disabled={blocked}
        onPress={()=>setChoice(palette.subSeason)}>
        <Text style={styles.optionTitle}>{palette.label}</Text>
        <View style={styles.reviewSwatches}>{palette.colors.map((color,index)=><View key={index} style={[styles.reviewSwatch,{backgroundColor:color.hex}]}/>)}</View>
        {palette.subSeason===automatic.subSeason?<Text style={styles.optionDetail}>Automatic recommendation</Text>:automatic.evidence?.alternative===palette.subSeason?<Text style={styles.optionDetail}>Alternative match</Text>:null}
      </Pressable>)}
    </View>
    <Text accessibilityLiveRegion="polite" style={shared.body}>Palette to save: {getSubSeasonLabel(choice??automatic.subSeason)}{choice!==null?" · Your selected styling palette":""}</Text>
    <View style={styles.navigation}>
      <Pressable style={styles.secondaryButton} onPress={onBack} disabled={saving}><Text style={styles.secondaryButtonText}>{backLabel}</Text></Pressable>
      <Pressable style={styles.primaryButton} onPress={()=>onSave(choice)} disabled={blocked}><Text style={styles.primaryButtonText}>{saving?"Saving…":"Save colour profile"}</Text></Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  reviewGrid:{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",gap:8},
  reviewCard:{width:"48%",padding:10,borderWidth:1,borderColor:"#ECE9E1",borderRadius:9,gap:8},
  reviewSwatches:{flexDirection:"row",flexWrap:"wrap",overflow:"hidden",borderRadius:5},
  reviewSwatch:{width:"16.666666%",height:22},
  loading: {
    padding: 40,
    alignItems: 'center',
  },
  eyebrow: {
    color: '#969184',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  seasonTitle: {
    color: '#243B53',
    fontSize: 27,
    fontWeight: '600',
    letterSpacing: -0.7,
  },
  clarityComparison: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 18,
    marginBottom: 8,
  },
  clarityGroup: {
    flex: 1,
    gap: 9,
  },
  clarityLabel: {
    color: '#243B53',
    fontSize: 12,
    fontWeight: '600',
  },
  claritySwatches: {
    flexDirection: 'row',
    gap: 6,
  },
  claritySwatch: {
    flex: 1,
    height: 42,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(30, 30, 30, 0.08)',
  },
  progressTrack: {
    height: 4,
    borderRadius: 4,
    backgroundColor: '#ECE9E1',
    overflow: 'hidden',
    marginTop: 12,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#647C70',
    borderRadius: 4,
  },
  progressLabel: {
    color: '#969184',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: 5,
  },
  option: {
    padding: 15,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#ECE9E1',
    gap: 7,
  },
  optionSelected: {
    borderColor: '#647C70',
    backgroundColor: '#F2F5F0',
  },
  optionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  optionTitle: {
    color: '#243B53',
    fontSize: 14,
    fontWeight: '600',
  },
  optionTitleSelected: {
    color: '#496655',
  },
  optionDetail: {
    color: '#77776F',
    fontSize: 12,
    lineHeight: 18,
  },
  radio: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#C7C4B9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    borderColor: '#647C70',
  },
  radioDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#647C70',
  },
  navigation: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  primaryButton: {
    backgroundColor: '#243B53',
    borderRadius: 12,
    paddingHorizontal: 19,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: '#DCD8CE',
    borderRadius: 12,
    paddingHorizontal: 17,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#243B53',
    fontSize: 12,
    fontWeight: '600',
  },
  resetButton: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  resetButtonText: {
    color: '#9B625C',
    fontSize: 12,
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.55,
  },
  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F0EEE8',
  },
  swatch: {
    width: 42,
    height: 42,
    borderRadius: 11,
  },
  colorDetails: {
    flex: 1,
    gap: 3,
  },
  colorName: {
    color: '#243B53',
    fontSize: 13,
    fontWeight: '600',
  },
  hex: {
    color: '#969184',
    fontSize: 11,
  },
  category: {
    color: '#969184',
    fontSize: 10,
    textTransform: 'capitalize',
  },
  disclaimer: {
    color: '#969184',
    fontSize: 11,
    lineHeight: 18,
    paddingHorizontal: 3,
  },
  errorBox: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#F8EEEC',
  },
  errorText: {
    color: '#965D55',
    fontSize: 12,
    lineHeight: 18,
  },
});
