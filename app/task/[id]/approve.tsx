import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ApprovalBeforeActionScreen } from '@/features/authority';

/** 36 · Approval before action (BM-021, Berfin). Figma frame: 36 · BM-021 · Approval before action · Berfin */
export default function ApprovalBeforeActionRoute() {
  const router = useRouter();
  const { id = 'demo', actionId = 'act-demo' } = useLocalSearchParams<{ id: string; actionId?: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }} />
      <ApprovalBeforeActionScreen
        actionId={actionId}
        onApproved={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
        onChange={() => router.push(`/task/${id}/summary`)}
        onCancelled={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
        asSheet
      />
    </>
  );
}
