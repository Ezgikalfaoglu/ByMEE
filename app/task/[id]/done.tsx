import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { TaskDoneScreen } from '@/features/assistant';

/** A job you hand over opens here already done (22 Dec, Hakan Hoca: no questions, the result first). */
export default function TaskDoneRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <TaskDoneScreen
        taskId={id}
        onEdit={() => router.push({ pathname: '/task/[id]/summary', params: { id, from: 'done' } })}
        onOpenOption={(optionId) => router.push({ pathname: '/task/[id]/found/[optionId]', params: { id, optionId } })}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
      />
    </>
  );
}
