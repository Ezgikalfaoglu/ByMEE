import { Stack, useRouter, type Href } from 'expo-router';
import { PriceTrackingScreen, WATCH_TASK_ID } from '@/features/task-tools';

/** 27 · Price tracking (BM-066, Eda). Figma frame: 27 · BM-066 · Price tracking · Eda */
export default function PriceTrackingRoute() {
  const router = useRouter();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <PriceTrackingScreen
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/home' as Href))}
        onBooked={(outcome) => {
          if (outcome.kind === 'approve')
            router.push(`/task/${WATCH_TASK_ID}/${outcome.screen}?actionId=${encodeURIComponent(outcome.actionId)}` as Href);
        }}
      />
    </>
  );
}
