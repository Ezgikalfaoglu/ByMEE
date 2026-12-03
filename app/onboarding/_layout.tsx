import { Stack } from 'expo-router';
import { rootScreenOptions, subScreenOptions } from '@/navigation/stackOptions';

export const unstable_settings = { initialRouteName: 'index' };

/** BM-006: onboarding 01 Welcome, 02 Language, 07 Permissions and data sources, 08 Voice introduction. No tab bar; every onboarding screen draws its own header (Figma), so the stack header is hidden. */
export default function Layout() {
  return (
    <Stack screenOptions={subScreenOptions}>
      <Stack.Screen name="index" options={rootScreenOptions} />
      <Stack.Screen name="language" options={rootScreenOptions} />
      <Stack.Screen name="permissions" options={rootScreenOptions} />
      <Stack.Screen name="about-you" options={rootScreenOptions} />
    </Stack>
  );
}
