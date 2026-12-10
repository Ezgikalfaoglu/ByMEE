import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { RecommendationsScreen } from '@/features/task-tools';

/** 24 · Recommendations (BM-043, Eda). Figma frame: 24 · BM-043 · Recommendations · Eda */
export default function RecommendationsRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  const go = (href: string) => router.push(href as Href);
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <RecommendationsScreen
        taskId={id}
        onBack={() => (router.canGoBack() ? router.back() : go(`/task/${id}`))}
        onCompare={() => go(`/task/${id}/options/compare`)}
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
