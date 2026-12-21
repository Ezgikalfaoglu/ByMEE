import { Stack } from 'expo-router';
import { MessagesScreen } from '@/features/proactive/screens/StageScreens';

/** Beemy's messages (v3, 21 Dec): opens when you tap Beemy on Home. */
export default function BeemyRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <MessagesScreen />
    </>
  );
}
