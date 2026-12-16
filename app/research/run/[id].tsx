import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { RunLogScreen } from '@/features/task-tools';

/** 51 · Run log (BM-073, Eda). Figma frame: 51 · BM-073 · Run log · Eda */
export default function RunLogRoute() {
  const router = useRouter();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const go = (href: string) => router.push(href as Href);
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <RunLogScreen
        key={id}
        runId={id}
        onBack={() => (router.canGoBack() ? router.back() : go('/research'))}
        onCompare={() => go(`/research/compare?run=${encodeURIComponent(id)}`)}
        onNewRun={() => go('/research/run/new')}
      />
    </>
  );
}
