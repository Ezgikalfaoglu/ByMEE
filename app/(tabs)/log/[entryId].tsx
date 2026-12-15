import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { LogEntryDetailsScreen } from '@/features/authority';

/** 46 · Log entry details (BM-071, Berfin). Figma frame: 46 · BM-071 · Log entry details · Berfin */
export default function LogEntryDetailsRoute() {
  const router = useRouter();
  const { entryId = '' } = useLocalSearchParams<{ entryId: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <LogEntryDetailsScreen
        entryId={entryId}
        onBack={() => router.back()}
        onCancelBooking={(actionId, taskId) => router.push({ pathname: '/task/[id]/approve', params: { id: taskId, actionId } })}
      />
    </>
  );
}
