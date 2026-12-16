import { useLocalSearchParams, useRouter } from 'expo-router';
import { VoiceQuestionScreen } from '@/features/authority';

/** 39 · Voice question (BM-022, Berfin). Figma frame: 39 · BM-022 · Voice question · Berfin */
export default function VoiceQuestionRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  return <VoiceQuestionScreen taskId={id} onAnswered={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))} onClose={() => (router.canGoBack() ? router.back() : router.replace('/tasks'))} />;
}
