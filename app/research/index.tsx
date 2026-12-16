import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ScenarioLibraryScreen } from '@/features/task-tools';

/** 32 · Scenario library (BM-068, Eda). Figma frame: 32 · BM-068 · Scenario library · Eda */
export default function ScenarioLibraryRoute() {
  const router = useRouter();
  const { selected } = useLocalSearchParams<{ selected?: string }>();
  const go = (href: string) => router.push(href as Href);
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ScenarioLibraryScreen
        selectedId={selected}
        onBack={() => (router.canGoBack() ? router.back() : go('/profile'))}
        onNewRun={(id) => go(`/research/run/new?scenario=${encodeURIComponent(id)}`)}
      />
    </>
  );
}
