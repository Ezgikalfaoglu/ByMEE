import { Stack, useRouter, type Href } from 'expo-router';
import { InboxScreen } from '@/features/task-tools';

/** 29 · Inbox summary (BM-054, Eda). Figma frame: 29 · BM-054 · Inbox summary · Eda */
export default function InboxSummaryRoute() {
  const router = useRouter();
  const go = (href: string) => router.push(href as Href);
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <InboxScreen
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
