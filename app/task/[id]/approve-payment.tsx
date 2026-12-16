import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { PaymentApprovalScreen } from '@/features/authority';

/** 37 · Payment approval (BM-030, Berfin). Figma frame: 37 · BM-030 · Payment approval · Berfin */
export default function PaymentApprovalRoute() {
  const router = useRouter();
  const { id = 'demo', actionId = 'pay-demo' } = useLocalSearchParams<{ id: string; actionId?: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <PaymentApprovalScreen
        actionId={actionId}
        onPaid={() => router.replace(`/task/${id}/result`)}
        onCancelled={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
        onReasonPress={() => router.push({ pathname: '/task/[id]/new-limit', params: { id, actionId } })}
      />
    </>
  );
}
