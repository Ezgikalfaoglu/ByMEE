import { Stack } from 'expo-router';
import { DoneScreen } from '@/features/proactive/screens/StageScreens';

/** What Beemy did ("4 done" on Home), each with Undo. */
export default function DoneRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <DoneScreen />
    </>
  );
}
