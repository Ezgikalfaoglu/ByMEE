import { Stack, useRouter, type Href } from 'expo-router';
import { useToast } from '@/components';
import { MessageSearchScreen, SEARCH_TASK_ID } from '@/features/task-tools';
import { useI18n } from '@/i18n';

/** 31 · Message search (BM-076, Eda). Figma frame: 31 · BM-076 · Message search · Eda */
export default function MessageSearchRoute() {
  const router = useRouter();
  const toast = useToast();
  const { t } = useI18n();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <MessageSearchScreen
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
