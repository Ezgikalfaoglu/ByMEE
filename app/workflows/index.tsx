import { Stack, useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { LearnedWorkflowsScreen } from '@/features/task-tools';

/** 49 · Learned workflows (BM-080, Eda). Figma frame: 49 · BM-080 · Learned workflows · Eda */
export default function LearnedWorkflowsRoute() {
  const router = useRouter();
  // Back from 48 (Finish) the list is read again, so the new workflow shows.
  const [visit, setVisit] = useState(0);
  useFocusEffect(useCallback(() => setVisit((v) => v + 1), []));
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <LearnedWorkflowsScreen
        key={visit}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/' as Href))}
        onTeach={(name) => router.push((name ? `/workflows/teach?name=${encodeURIComponent(name)}` : '/workflows/teach') as Href)}
      />
    </>
  );
}
