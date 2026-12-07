// Static checks for the native release contract; no device builds, credentials
// or live account mutations.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {test} from 'node:test';
const mobile=new URL('../apps/mobile/',import.meta.url);
const read=name=>readFileSync(new URL(name,mobile),'utf8');
const app=JSON.parse(read('app.json')).expo;
const eas=JSON.parse(read('eas.json'));
const pkg=JSON.parse(read('package.json'));
test('Expo Router is the sole native entry point',()=>{
  assert.equal(pkg.main,'expo-router/entry');
  assert.ok(existsSync(new URL('src/app/_layout.tsx',mobile)));
  assert.ok(existsSync(new URL('src/app/auth/callback.tsx',mobile)));
  assert.ok(!existsSync(new URL('App.tsx',mobile)));
  assert.ok(!existsSync(new URL('package-lock.json',mobile)),'Use the root workspace lockfile');
});
test('native build identifiers and the callback scheme are stable',()=>{
  assert.equal(app.scheme,'swatchwell');
  assert.equal(app.ios.bundleIdentifier,'app.swatchwell.mobile');
  assert.equal(app.android.package,app.ios.bundleIdentifier);
  assert.ok(Number(app.ios.buildNumber)>0);
  assert.ok(app.android.versionCode>0);
});
test('native build profiles use only the shared public account configuration',()=>{
  const example=Object.fromEntries(read('.env.example').trim().split(/\r?\n/).map(line=>{const i=line.indexOf('=');return[line.slice(0,i),line.slice(i+1)];}));
  for(const name of ['preview','production']){
    const env=eas.build[name].env;
    assert.deepEqual(env,example);
    assert.deepEqual(Object.keys(env).sort(),['EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY','EXPO_PUBLIC_SUPABASE_URL']);
    assert.ok(env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.startsWith('sb_publishable_'));
    assert.equal(new URL(env.EXPO_PUBLIC_SUPABASE_URL).hostname,'uafuoobiouxscsqkkcep.supabase.co');
  }
  assert.equal(eas.build.preview.android.buildType,'apk');
  assert.equal(eas.build.simulator.ios.simulator,true);
});
test('image-picker does not request camera or microphone access',()=>{
  const picker=app.plugins.find(plugin=>Array.isArray(plugin)&&plugin[0]==='expo-image-picker');
  assert.ok(picker);
  assert.equal(picker[1].cameraPermission,false);
  assert.equal(picker[1].microphonePermission,false);
  assert.match(picker[1].photosPermission,/wardrobe/i);
});

test('native auth uses device-bound encrypted storage and secure UUIDs',()=>{
  const plugin=app.plugins.find(value=>Array.isArray(value)&&value[0]==='expo-secure-store');
  assert.equal(plugin?.[1]?.configureAndroidBackup,true);
  assert.equal(pkg.dependencies['expo-crypto'],'~58.0.9');
  assert.equal(pkg.dependencies['expo-secure-store'],'~58.0.3');
  assert.match(read('src/lib/supabase.ts'),/storage: Platform\.OS === 'web' \? undefined : nativeSessionStorage/);
  assert.match(read('src/lib/native-session-storage.ts'),/WHEN_UNLOCKED_THIS_DEVICE_ONLY/);
  assert.match(read('src/lib/native-session-storage.ts'),/aesEncryptAsync/);
  assert.match(read('src/lib/native-uuid.ts'),/import \{randomUUID\} from 'expo-crypto'/);
});
