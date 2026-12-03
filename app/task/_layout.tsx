import { Stack } from 'expo-router';
import { subScreenOptions } from '@/navigation/stackOptions';

/** BM-006: task flow, no tab bar. Berfin 21–23, 35–44 and Eda 24–26, 28. 39 Voice question draws its own header. */
export default function TaskLayout() {
  return (
    <Stack screenOptions={{ ...subScreenOptions, title: '' }}>
      <Stack.Screen name="[id]/question" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
      {/* 36 draws its own sheet over the dimmed task screen (BM-021, Berfin): transparent modal, no native header. */}
      <Stack.Screen
        name="[id]/approve"
        options={{ presentation: 'transparentModal', animation: 'slide_from_bottom', headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
      />
    </Stack>
  );
}
