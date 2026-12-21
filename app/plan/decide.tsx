import { Stack } from 'expo-router';
import { AgentDecisionScreen } from '@/features/proactive/screens/AgentScreens';

/** The one decision Beemy brings back (21 Dec demo). Booking goes to 37. */
export default function DecideRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <AgentDecisionScreen />
    </>
  );
}
