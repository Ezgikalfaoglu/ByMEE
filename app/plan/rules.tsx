import { Stack } from 'expo-router';
import { RulesScreen } from '@/features/proactive/screens/AgentScreens';

/** What Beemy may do without asking (v2, 21 Dec). */
export default function RulesRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <RulesScreen />
    </>
  );
}
