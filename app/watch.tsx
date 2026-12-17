import { useCallback, useState } from 'react';
import { Stack, useFocusEffect, useRouter, type Href } from 'expo-router';
import { PriceTrackingScreen, WATCH_TASK_ID } from '@/features/task-tools';

/** 27 · Price tracking (BM-066, Eda). Figma frame: 27 · BM-066 · Price tracking · Eda */
export default function PriceTrackingRoute() {
  const router = useRouter();
  // Back from 37: read the paid state again.
  const [refreshKey, setRefreshKey] = useState(0);
  useFocusEffect(useCallback(() => setRefreshKey((k) => k + 1), []));
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <PriceTrackingScreen
        refreshKey={refreshKey}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/home' as Href))}
        onBooked={(outcome) => {
          if (outcome.kind === 'approve')
            router.push(`/task/${WATCH_TASK_ID}/${outcome.screen}?actionId=${encodeURIComponent(outcome.actionId)}` as Href);
        }}
      />
    </>
  );
}
