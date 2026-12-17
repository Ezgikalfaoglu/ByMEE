import { useLocalSearchParams, useRouter } from 'expo-router';
import { VoiceQuestionScreen } from '@/features/authority';

/**
 * 39 · Voice question (BM-022, Berfin). Figma frame: 39 · BM-022 · Voice question · Berfin
 * After the answer the task's own plan opens (phone test, 17 Dec: going back left only the Antalya card).
 */
export default function VoiceQuestionRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  return <VoiceQuestionScreen taskId={id} onAnswered={() => router.replace(`/task/${id}`)} onClose={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))} />;
}
