import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { LivePlanScreen } from '@/features/assistant';
import { isTaskResultVerified } from '@/features/authority';

/** 22 · Live plan (BM-034, Berfin). Figma frame: 22 · BM-034 · Live plan · Berfin */
export default function LivePlanRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <LivePlanScreen
        taskId={id}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
        onAgents={() => router.push({ pathname: '/agents', params: { taskId: id } })}
        onApprove={(actionId) => router.push({ pathname: actionId.startsWith('pay') ? '/task/[id]/approve-payment' : '/task/[id]/approve', params: { id, actionId } })}
        onLogEntry={(logEntryId) => router.push({ pathname: '/log/[entryId]', params: { entryId: logEntryId } })}
        onChangePlan={() => router.push(`/task/${id}/summary`)}
        onStop={() => router.push(`/task/${id}/stop`)}
        onCompleted={() => router.replace(`/task/${id}/result`)}
        isVerified={() => isTaskResultVerified(id)}
        onPlanChanged={() => router.push(`/task/${id}/replan`)}
        onVoice={() => router.push({ pathname: '/voice', params: { taskId: id } })}
        onOpenOption={(optionId) => router.push({ pathname: '/task/[id]/found/[optionId]', params: { id, optionId } })}
        onNoValidOption={() => router.replace(`/task/${id}/stopped`)}
      />
    </>
  );
}
