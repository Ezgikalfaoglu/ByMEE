import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { TaskSummaryScreen } from '@/features/assistant';
import { useI18n } from '@/i18n';

/** 21 · Task summary (BM-020, Berfin). Figma frame: 21 · BM-020 · Task summary · Berfin */
export default function TaskSummaryRoute() {
  const router = useRouter();
  const { t } = useI18n();
  const { id = 'demo', from } = useLocalSearchParams<{ id: string; from?: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <TaskSummaryScreen
        taskId={id}
        // 22 Dec: opened with Edit from the done screen, Save goes back to it with the new facts.
        onStart={(target) => (target === 'authority' ? router.push(`/task/${id}/authority`) : router.replace(from === 'done' ? `/task/${id}/done` : `/task/${id}`))}
        startLabel={from === 'done' ? t('taskSummary.save') : undefined}
        onCorrectByVoice={() => router.push({ pathname: '/voice', params: { taskId: id } })}
        onEditPermissions={() => router.push({ pathname: '/task/[id]/authority', params: { id, from: 'summary' } })}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))}
      />
    </>
  );
}
