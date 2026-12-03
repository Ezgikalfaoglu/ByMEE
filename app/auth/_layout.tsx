import { Stack } from 'expo-router';
import { rootScreenOptions, subScreenOptions } from '@/navigation/stackOptions';

/** BM-006: account 03 Sign up, 04 Verify code, 05 Log in, 06 Forgot password. No tab bar. Each screen draws its own header (Figma), so the stack header is hidden. */
export default function Layout() {
  return (
    <Stack screenOptions={subScreenOptions}>
      <Stack.Screen name="sign-up" options={rootScreenOptions} />
      <Stack.Screen name="verify" options={rootScreenOptions} />
      <Stack.Screen name="log-in" options={rootScreenOptions} />
      <Stack.Screen name="forgot-password" options={rootScreenOptions} />
    </Stack>
  );
}
