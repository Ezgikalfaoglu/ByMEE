import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { NoValidOptionScreen } from '@/features/authority';

/** 42 · No valid option (BM-048, Berfin). Figma frame: 42 · BM-048 · No valid option · Berfin */
export default function NoValidOptionRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <NoValidOptionScreen
        taskId={id}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
        onTried={() => router.replace(`/task/${id}`)}
        onStopped={() => router.replace('/tasks')}
        onNeedsLimit={(s) => router.push({ pathname: '/task/[id]/new-limit', params: { id, suggested: String(s.amount ?? '') } })}
      />
    </>
  );
}
