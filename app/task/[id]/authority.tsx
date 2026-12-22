import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AuthorityScreen } from '@/features/authority';

/** 35 · Authority setup (BM-013, Berfin). Figma frame: 35 · BM-013 · Authority setup · Berfin */
export default function AuthoritySetupRoute() {
  const router = useRouter();
  const { id = 'demo', from } = useLocalSearchParams<{ id: string; from?: string }>();
  // 22 Dec: opened from the new-task tiles, Save goes back to them; the task has not started yet.
  const back = () => (router.canGoBack() ? router.back() : router.replace(from === 'summary' ? `/task/${id}/summary` : '/tasks'));
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <AuthorityScreen taskId={id} onSaved={() => (from === 'summary' ? back() : router.replace(`/task/${id}`))} onBack={back} />
    </>
  );
}
