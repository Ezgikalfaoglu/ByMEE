import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { DataSharingApprovalScreen } from '@/features/authority';

/** 38 · Data sharing approval (BM-038, Berfin). Figma frame: 38 · BM-038 · Data sharing approval · Berfin */
export default function DataSharingApprovalRoute() {
  const router = useRouter();
  const { actionId = 'share-demo' } = useLocalSearchParams<{ id: string; actionId?: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <DataSharingApprovalScreen actionId={actionId} onShared={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))} onCancelled={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))} />
    </>
  );
}
