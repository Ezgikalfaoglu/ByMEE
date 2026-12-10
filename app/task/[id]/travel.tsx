import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { TravelPlanScreen } from '@/features/task-tools';

/** 26 · Travel plan (BM-053, Eda). Figma frame: 26 · BM-053 · Travel plan · Eda */
export default function TravelPlanRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  const go = (href: string) => router.push(href as Href);
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <TravelPlanScreen
        taskId={id}
        onBack={() => (router.canGoBack() ? router.back() : go(`/task/${id}/options`))}
        onCalendar={(outcome) => {
          if (outcome.kind === 'approve' && outcome.actionId) go(`/task/${id}/approve?actionId=${encodeURIComponent(outcome.actionId)}`);
        }}
      />
    </>
  );
}
