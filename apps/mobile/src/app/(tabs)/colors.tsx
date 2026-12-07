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
  getSubSeasonLabel,
  COLOUR_CLARITY_SWATCHES,
  SEASONAL_QUESTIONS,
  type SeasonalProfile,
  type SeasonalAnalysisResult,
  type SubSeason,
} from '@swatchwell/color-engine';

import Screen, { styles as shared } from '../../components/Screen';
import { supabase } from '../../lib/supabase';
import { useNativeStyleRefresh } from '../../lib/use-native-style-refresh';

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

  if (!profile || typeof profile !== 'object') return null;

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
  const owner=useRef<string|null>(null),saveBusy=useRef(false),dirtyRef=useRef(false);
  const [dirty,setDirty]=useState(false);
  const [ready,setReady]=useState(false);
  function setDraftDirty(value:boolean){dirtyRef.current=value;setDirty(value);}

  const [profile, setProfile] = useState<SeasonalProfile>(INITIAL_PROFILE);
  const [storedProfile, setStoredProfile] =
    useState<StoredColorProfile | null>(null);

  const [step, setStep] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const currentQuestion = SEASONAL_QUESTIONS[step];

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
    const client = supabase;
    const version = ++loadVersion.current;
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
        .select('color_profile')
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

      const restored = readStoredProfile(data?.color_profile);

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
      owner.current=id;loadVersion.current++;saveBusy.current=false;setDraftDirty(false);
      setReady(false);setSaving(false);setUserId(id);setStoredProfile(null);setProfile(INITIAL_PROFILE);setStep(0);setLoading(Boolean(id));setError('');
      if(timer!==undefined)clearTimeout(timer);
      if(id)timer=setTimeout(()=>{if(active)void loadData();},0);
    });
    return()=>{active=false;owner.current=null;loadVersion.current++;if(timer!==undefined)clearTimeout(timer);auth?.data.subscription.unsubscribe();};
  },[loadData]);

  useNativeStyleRefresh(userId,loadData,loading||saving||dirty);


  function updateAnswer(value: string) {
    if(saveBusy.current)return;
    setDraftDirty(true);
    setProfile((current) => ({
      ...current,
      [currentQuestion.key]: value,
    }) as SeasonalProfile);

    setStoredProfile(null);
    setError('');
  }

  async function saveProfile() {
    const client = supabase;

    if(saveBusy.current||loading)return;
    if (!client || !userId || !ready || owner.current!==userId) {
      setError('Sign in to save your colour profile.');
      return;
    }

    const nextProfile = createStoredProfile(profile);
    const version=loadVersion.current;
    const current=()=>version===loadVersion.current&&owner.current===userId;

    try {
      saveBusy.current=true;
      setSaving(true);
      setError('');

      const {
        data: { user },
        error: authError,
      } = await client.auth.getUser();

      if (authError) throw authError;
      if (!user || user.id !== userId || !user.email_confirmed_at || !current()) {
        throw new Error('Your account changed. Please try again.');
      }

      const values = {
        color_profile: nextProfile,
        updated_at: new Date().toISOString(),
      };

      const { data, error: updateError } = await client
        .from('user_style_data')
        .update(values)
        .eq('user_id', user.id)
        .select('user_id')
        .maybeSingle();

      if (updateError) throw updateError;

      if (!data) {
        const { error: insertError } = await client
          .from('user_style_data')
          .insert({
            user_id: user.id,
            wardrobe: [],
            saved_outfits: [],
            ...values,
          });

        if (insertError) {
          if (insertError.code !== '23505') throw insertError;

          const { error: retryError } = await client
            .from('user_style_data')
            .update(values)
            .eq('user_id', user.id);

          if (retryError) throw retryError;
        }
      }

      const {
        data: { user: latestUser },
        error: latestAuthError,
      } = await client.auth.getUser();

      if (latestAuthError) throw latestAuthError;
      if (latestUser?.id !== user.id || !latestUser.email_confirmed_at || !current()) return;

      setStoredProfile(nextProfile);setDraftDirty(false);
      Alert.alert('Profile saved', 'Your colour profile is now saved to your account.');
    } catch {
      if(current())setError('Your colour profile could not be saved. Please try again.');
    } finally {
      if(current()){saveBusy.current=false;setSaving(false);}
    }
  }

  async function resetProfile() {
    const client = supabase;

    if (!client || !userId||!ready||saveBusy.current||loading||owner.current!==userId) return;
    const version=loadVersion.current;
    const current=()=>version===loadVersion.current&&owner.current===userId;

    try {
      saveBusy.current=true;
      setSaving(true);
      setError('');

      const {
        data: { user },
        error: authError,
      } = await client.auth.getUser();

      if (authError) throw authError;
      if (!user || user.id !== userId || !user.email_confirmed_at || !current()) {
        throw new Error('Your account changed.');
      }

      const { data:resetRow,error: resetError } = await client
        .from('user_style_data')
        .update({
          color_profile: null,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id).select('user_id').maybeSingle();

      if (resetError||!resetRow) throw resetError??new Error('Profile unavailable.');
      if(!current())return;
      setDraftDirty(false);
      setStoredProfile(null);
      setProfile(INITIAL_PROFILE);
      setStep(0);

      Alert.alert('Profile reset', 'You can complete the questionnaire again.');
    } catch {
      if(current())setError('Your colour profile could not be reset. Please try again.');
    } finally {
      if(current()){saveBusy.current=false;setSaving(false);}
    }
  }

  function confirmReset() {
    Alert.alert(
      'Reset colour profile?',
      'Your saved seasonal profile will be removed from your account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => void resetProfile(),
        },
      ],
    );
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
      ) : storedProfile && result && palette ? (
        <>
          <View style={shared.card}>
            <Text style={styles.eyebrow}>YOUR CURRENT PROFILE</Text>
            <Text style={styles.seasonTitle}>{palette.label}</Text>
            <Text style={shared.body}>
              {result.season.charAt(0).toUpperCase() + result.season.slice(1)}
              {' · '}
              {result.confidence.charAt(0).toUpperCase() +
                result.confidence.slice(1)}{' '}
              confidence
            </Text>
            <Text style={shared.body}>
              {result.status === 'needs_review'
                ? 'There was limited information available. Use this palette as a starting point.'
                : 'Your answers have been matched with the closest seasonal profile.'}
            </Text>

            <Pressable
              style={styles.secondaryButton}
              disabled={saving||!ready}
              onPress={() => {
                setDraftDirty(true);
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
                profile[currentQuestion.key] === option.value;

              return (
                <Pressable
                  key={option.value}
                  onPress={() => updateAnswer(option.value)}
                  disabled={saving}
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
                  <Text style={styles.optionDetail}>
                    {option.detail}
                  </Text>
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

              {step < SEASONAL_QUESTIONS.length - 1 ? (
                <Pressable
                  style={styles.primaryButton}
                  onPress={() => {setDraftDirty(true);setStep((current) => current + 1);}}
                  disabled={saving}
                >
                  <Text style={styles.primaryButtonText}>Continue</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={[
                    styles.primaryButton,
                    saving && styles.disabledButton,
                  ]}
                  onPress={() => void saveProfile()}
                  disabled={saving||!ready}
                >
                  <Text style={styles.primaryButtonText}>
                    {saving ? 'Saving…' : 'Save colour profile'}
                  </Text>
                </Pressable>
              )}
            </View>
            {dirty&&<Pressable style={styles.secondaryButton} disabled={saving} onPress={()=>{setDraftDirty(false);void loadData();}}><Text style={styles.secondaryButtonText}>Discard unsaved changes</Text></Pressable>}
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

const styles = StyleSheet.create({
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
