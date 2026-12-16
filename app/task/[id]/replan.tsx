import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { PlanChangedScreen } from '@/features/authority';

/** 41 · Plan changed (BM-056, Berfin). Figma frame: 41 · BM-056 · Plan changed · Berfin */
export default function PlanChangedRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <PlanChangedScreen
        taskId={id}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
        onAccepted={(result) =>
          result.next === 'plan'
            ? router.replace(`/task/${id}`)
            : router.replace({ pathname: '/task/[id]/approve-payment', params: { id, actionId: result.actionId } })
        }
        onShowOthers={() => router.push(`/task/${id}/options`)}
      />
    </>
  );
}
