import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useToast } from '@/components';
import { TeachByShowingScreen } from '@/features/task-tools';
import { useI18n } from '@/i18n';

/** 48 · Teach by showing (BM-079, Eda). Figma frame: 48 · BM-079 · Teach by showing · Eda */
export default function TeachByShowingRoute() {
  const router = useRouter();
  const toast = useToast();
  const { t, lang } = useI18n();
  // 49's mic passes the name the user said.
  const { name } = useLocalSearchParams<{ name?: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <TeachByShowingScreen
        initialName={name}
        onSaved={(workflow) => {
          toast(t('teach.saved', { name: workflow.name[lang] }));
          router.dismissTo('/workflows' as Href);
        }}
        onDiscarded={() => (router.canGoBack() ? router.back() : router.replace('/workflows' as Href))}
      />
    </>
  );
}
