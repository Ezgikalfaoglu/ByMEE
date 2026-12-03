import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AgentsScreen } from '@/features/assistant';

/** 23 · Agents (BM-035, Berfin). Figma frame: 23 · BM-035 · Agents · Berfin */
export default function AgentsRoute() {
  const router = useRouter();
  const { taskId = 'demo' } = useLocalSearchParams<{ taskId?: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <AgentsScreen
        taskId={taskId}
        onBack={() => router.back()}
        onAgentPress={(agent) => router.push({ pathname: '/log', params: { agent: agent.name } })}
      />
    </>
  );
}
