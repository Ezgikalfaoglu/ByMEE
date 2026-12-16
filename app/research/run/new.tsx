import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { RunSetupScreen } from '@/features/task-tools';
import type { Condition, Lang } from '@/types/common';

/** 33 · Run setup (BM-069, Eda). Figma frame: 33 · BM-069 · Run setup · Eda */
export default function RunSetupRoute() {
  const router = useRouter();
  const { scenario = 'KAR-01', condition, langs, reps } = useLocalSearchParams<{ scenario?: string; condition?: string; langs?: string; reps?: string }>();
  const go = (href: string) => router.push(href as Href);
  // "Run again" / "Run A" on 34 A/B comparison open this with the same setup.
  const initial = {
    ...(condition === 'A' || condition === 'B' ? { condition: condition as Condition } : {}),
    ...(langs ? { langs: langs.split(',').filter((l): l is Lang => l === 'en' || l === 'tr') } : {}),
    ...(reps && Number(reps) >= 1 && Number(reps) <= 10 ? { repetitions: Number(reps) } : {}),
  };
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <RunSetupScreen
        key={`${scenario}-${condition ?? ''}-${langs ?? ''}-${reps ?? ''}`}
        scenarioId={scenario}
        initial={initial}
        onBack={() => (router.canGoBack() ? router.back() : go('/research'))}
        onChangeScenario={(id) => router.replace(`/research?selected=${encodeURIComponent(id)}` as Href)}
        onStarted={(run) => router.replace(`/research/run/${encodeURIComponent(run.id)}` as Href)}
      />
    </>
  );
}
