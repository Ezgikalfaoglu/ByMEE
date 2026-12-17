import { useCallback, useState } from 'react';
import { Stack, useFocusEffect, useRouter, type Href } from 'expo-router';
import { InboxScreen } from '@/features/task-tools';

/** 29 · Inbox summary (BM-054, Eda). Figma frame: 29 · BM-054 · Inbox summary · Eda */
export default function InboxSummaryRoute() {
  const router = useRouter();
  const go = (href: string) => router.push(href as Href);
  // Back from 30 or 36: read the inbox again, so an answered mail leaves the list.
  const [refreshKey, setRefreshKey] = useState(0);
  useFocusEffect(useCallback(() => setRefreshKey((k) => k + 1), []));
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <InboxScreen
        refreshKey={refreshKey}
        onBack={() => (router.canGoBack() ? router.back() : go('/home'))}
        onOpen={(id) => go(`/inbox/${encodeURIComponent(id)}/reply`)}
        onDraftAll={(ids) => {
          const [first, ...rest] = ids;
          if (!first) return;
          go(`/inbox/${encodeURIComponent(first)}/reply?queue=${encodeURIComponent(rest.join(','))}&i=1&n=${ids.length}`);
        }}
      />
    </>
  );
}
