import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { TaskCompletedScreen } from '@/features/authority';

/** 44 · Task completed (BM-058, Berfin). Figma frame: 44 · BM-058 · Task completed · Berfin */
export default function TaskCompletedRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <TaskCompletedScreen
        taskId={id}
        onNotVerified={() => router.replace(`/task/${id}`)}
        onSeeLog={(taskId) => router.push({ pathname: '/log', params: { taskId } })}
        onHome={() => router.replace('/home')}
        onReceipt={(entryId) => router.push({ pathname: '/log/[entryId]', params: { entryId } })}
        onLearned={() => router.push('/profile/learned')}
      />
    </>
  );
}
