import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { NativeAccountProvider } from '../lib/native-account';

export default function RootLayout() {
  return (
    <NativeAccountProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:'#F7F6F1'}}}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="auth/callback" options={{gestureEnabled:false}} />
      </Stack>
    </NativeAccountProvider>
  );
}
