import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ComparisonScreen } from '@/features/task-tools';

/** 25 · Comparison table (BM-044, Eda). Figma frame: 25 · BM-044 · Comparison table · Eda */
export default function ComparisonTableRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  const go = (href: string) => router.push(href as Href);
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ComparisonScreen
        taskId={id}
        onBack={() => (router.canGoBack() ? router.back() : go(`/task/${id}/options`))}
        onChangeRules={() => go(`/task/${id}/summary`)}
        onChosen={(outcome) =>
          outcome.kind === 'approve'
            ? go(`/task/${id}/${outcome.screen}?actionId=${encodeURIComponent(outcome.actionId)}`)
            : go(`/task/${id}/result`)
        }
      />
    </>
  );
}
