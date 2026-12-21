import { Stack } from 'expo-router';
import { AgentActivityScreen } from '@/features/proactive/screens/AgentScreens';

/** Beemy's holiday work, step by step, as it happens (21 Dec demo). */
export default function PlanRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <AgentActivityScreen />
    </>
  );
}
