import { useCallback, useState } from 'react';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ReplyDraftScreen } from '@/features/task-tools';

/** 30 · Reply draft (BM-055, Eda). Figma frame: 30 · BM-055 · Reply draft · Eda */
export default function ReplyDraftRoute() {
  const router = useRouter();
  const { messageId = 'mail-hakan', queue = '', i, n } = useLocalSearchParams<{ messageId: string; queue?: string; i?: string; n?: string }>();
  const go = (href: string) => router.push(href as Href);
  // Back from 36: read the reply's status again (sent after approval).
  const [refreshKey, setRefreshKey] = useState(0);
  useFocusEffect(useCallback(() => setRefreshKey((k) => k + 1), []));
  const rest = queue ? queue.split(',').filter(Boolean) : [];
  const index = Number(i) || 0;
  const total = Number(n) || 0;
  const next = () => {
    const [first, ...others] = rest;
    if (first) router.replace(`/inbox/${encodeURIComponent(first)}/reply?queue=${encodeURIComponent(others.join(','))}&i=${index + 1}&n=${total}` as Href);
    else if (router.canGoBack()) router.back();
    else go('/inbox');
  };
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ReplyDraftScreen
        key={messageId}
        mailId={messageId}
        progress={index && total ? { index, total } : undefined}
        refreshKey={refreshKey}
        hasNext={rest.length > 0}
        onNext={next}
        onBack={() => (router.canGoBack() ? router.back() : go('/inbox'))}
        onSent={(outcome) => {
          if (outcome.kind === 'approve') go(`/task/inbox/approve?actionId=${encodeURIComponent(outcome.actionId)}`);
          else if (outcome.kind === 'sent') next();
        }}
      />
    </>
  );
}
