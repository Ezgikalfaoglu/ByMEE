import { useCallback, useState } from 'react';
import { Stack, useFocusEffect, useRouter, type Href } from 'expo-router';
import { useToast } from '@/components';
import { MessageSearchScreen, SEARCH_TASK_ID } from '@/features/task-tools';
import { useI18n } from '@/i18n';

/** 31 · Message search (BM-076, Eda). Figma frame: 31 · BM-076 · Message search · Eda */
export default function MessageSearchRoute() {
  const router = useRouter();
  const toast = useToast();
  const { t } = useI18n();
  // Back from 36: read "added to calendar" again.
  const [refreshKey, setRefreshKey] = useState(0);
  useFocusEffect(useCallback(() => setRefreshKey((k) => k + 1), []));
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <MessageSearchScreen
        refreshKey={refreshKey}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/inbox' as Href))}
        onAdded={(outcome) => {
          if (outcome.kind === 'approve') router.push(`/task/${SEARCH_TASK_ID}/approve?actionId=${encodeURIComponent(outcome.actionId)}` as Href);
        }}
        // Opening the full e-mail is outside Beemy (v6.3: out of scope); the simulation says so.
        onOpenEmail={() => toast(t('search.openInMail'))}
      />
    </>
  );
}
