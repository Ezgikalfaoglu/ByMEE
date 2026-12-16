import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useToast } from '@/components';
import { ABComparisonScreen } from '@/features/task-tools';
import { useI18n } from '@/i18n';

/** 34 · A/B comparison (BM-077, Eda). Figma frame: 34 · BM-077 · A/B comparison · Eda */
export default function ABComparisonRoute() {
  const router = useRouter();
  const toast = useToast();
  const { t } = useI18n();
  const { run } = useLocalSearchParams<{ run?: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ABComparisonScreen
        runId={run}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/research' as Href))}
        onRunSetup={(href) => router.push(href as Href)}
        onUsedB={() => toast(t('research.compare.usedB'))}
      />
    </>
  );
}
