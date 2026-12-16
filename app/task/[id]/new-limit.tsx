import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { NewLimitScreen } from '@/features/authority';

/** 43 · New limit (BM-057, Berfin). Figma frame: 43 · BM-057 · New limit · Berfin */
export default function NewLimitRoute() {
  const router = useRouter();
  const { id = 'demo', actionId, suggested } = useLocalSearchParams<{ id: string; actionId?: string; suggested?: string }>();
  const amount = suggested ? Number(suggested) : undefined;
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <NewLimitScreen
        taskId={id}
        actionId={actionId ?? null}
        suggested={amount !== undefined && Number.isFinite(amount) ? amount : undefined}
        onSet={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
        onKeep={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
      />
    </>
  );
}
