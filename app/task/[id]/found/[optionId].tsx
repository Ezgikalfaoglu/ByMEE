import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { FoundOptionScreen } from '@/features/assistant';

/** A found option opened from 22 · Live plan: pictures, facts, map, traffic and directions. */
export default function FoundOptionRoute() {
  const router = useRouter();
  const { id = 'demo', optionId = '' } = useLocalSearchParams<{ id: string; optionId: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <FoundOptionScreen taskId={id} optionId={optionId} onBack={() => (router.canGoBack() ? router.back() : router.replace(`/task/${id}`))} />
    </>
  );
}
