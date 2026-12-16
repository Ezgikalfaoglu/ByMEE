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
        // Payments start on 19 Type mode, 27 Price watch or 28 Offers, which show the booking themselves.
        // The result screen (44) belongs to the Antalya plan and sent a paid bus to the Antalya trip (web test, 17 Dec).
        onPaid={() => (router.canGoBack() ? router.back() : router.replace(`/task/${id}/result`))}
        onCancelled={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
        onReasonPress={() => router.push({ pathname: '/task/[id]/new-limit', params: { id, actionId } })}
      />
    </>
  );
}
