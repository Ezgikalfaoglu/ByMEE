import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { RunSetupScreen } from '@/features/task-tools';

/** 33 · Run setup (BM-069, Eda). Figma frame: 33 · BM-069 · Run setup · Eda */
export default function RunSetupRoute() {
  const router = useRouter();
  const { scenario = 'KAR-01' } = useLocalSearchParams<{ scenario?: string }>();
  const go = (href: string) => router.push(href as Href);
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <RunSetupScreen
        key={scenario}
        scenarioId={scenario}
        onBack={() => (router.canGoBack() ? router.back() : go('/research'))}
        onChangeScenario={(id) => router.replace(`/research?selected=${encodeURIComponent(id)}` as Href)}
        onStarted={(run) => router.replace(`/research/run/${encodeURIComponent(run.id)}` as Href)}
      />
    </>
  );
}
