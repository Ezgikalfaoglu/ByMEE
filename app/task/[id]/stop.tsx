import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { EmergencyStopScreen } from '@/features/authority';

/** 40 · Emergency stop (BM-047, Berfin). Figma frame: 40 · BM-047 · Emergency stop · Berfin */
export default function EmergencyStopRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <EmergencyStopScreen
        taskId={id}
        onCancel={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
        onResumed={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
        onDone={() => router.replace('/home')}
      />
    </>
  );
}
