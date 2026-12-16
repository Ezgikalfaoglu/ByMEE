import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AuthorityScreen } from '@/features/authority';

/** 35 · Authority setup (BM-013, Berfin). Figma frame: 35 · BM-013 · Authority setup · Berfin */
export default function AuthoritySetupRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <AuthorityScreen taskId={id} onSaved={() => router.replace(`/task/${id}`)} onBack={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))} />
    </>
  );
}
