import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { TaskSummaryScreen } from '@/features/assistant';

/** 21 · Task summary (BM-020, Berfin). Figma frame: 21 · BM-020 · Task summary · Berfin */
export default function TaskSummaryRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <TaskSummaryScreen
        taskId={id}
        onStart={(target) => (target === 'authority' ? router.push(`/task/${id}/authority`) : router.replace(`/task/${id}`))}
        onCorrectByVoice={() => router.push({ pathname: '/voice', params: { taskId: id } })}
        onEditPermissions={() => router.push({ pathname: '/task/[id]/authority', params: { id, from: 'summary' } })}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
      />
    </>
  );
}
