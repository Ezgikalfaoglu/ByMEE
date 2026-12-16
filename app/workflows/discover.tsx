import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useToast } from '@/components';
import { WorkflowDiscoveryScreen } from '@/features/task-tools';
import { useI18n } from '@/i18n';

/** 47 · Workflow discovery (BM-078, Eda). Figma frame: 47 · BM-078 · Workflow discovery · Eda */
export default function WorkflowDiscoveryRoute() {
  const router = useRouter();
  const toast = useToast();
  const { t, lang } = useI18n();
  // 10 For you (Automate) passes the routine id.
  const { routine } = useLocalSearchParams<{ routine?: string }>();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as Href));
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <WorkflowDiscoveryScreen
        routineId={routine}
        onBack={back}
        onAutomated={(workflow) => {
          toast(t('routines.automated', { name: workflow.name[lang] }));
          router.replace(`/workflows?created=${encodeURIComponent(workflow.id)}` as Href);
        }}
        onHidden={() => {
          toast(t('routines.hidden'));
          back();
        }}
      />
    </>
  );
}
