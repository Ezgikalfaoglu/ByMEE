import { useLocalSearchParams, useRouter } from 'expo-router';
import { VoiceAssistantScreen, applyVoiceCorrection, correctionSample, createTaskFromDraft, pickAttachment } from '@/features/assistant';
import { understandRequest } from '@/features/assistant/lib/understoodFacts';
import { useI18n } from '@/i18n';

/**
 * 18 · Voice assistant (BM-016, Berfin). Figma frame: 18 · BM-016 · Voice assistant · Berfin
 *
 * Opened with `taskId` (the mic on 21 Task summary or 22 Live plan), what you say
 * corrects that task and you go back to its summary. Without it, it starts a new task.
 */
export default function VoiceAssistantRoute() {
  const router = useRouter();
  const { lang } = useI18n();
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();

  if (taskId) {
    return (
      <VoiceAssistantScreen
        correcting
        sampleText={correctionSample(taskId, lang)}
        onDone={async (draft) => {
          await applyVoiceCorrection(taskId, draft, lang);
          router.replace(`/task/${taskId}/summary`);
        }}
        onKeyboard={() => router.replace(`/task/${taskId}/summary`)}
        onClose={() => (router.canGoBack() ? router.back() : router.replace(`/task/${taskId}/summary`))}
        onAttach={pickAttachment}
      />
    );
  }

  return (
    <VoiceAssistantScreen
      onDone={async (draft) => {
        // Live mode: the language model reads the transcript again (BM-088); otherwise the rules' draft.
        const read = draft.transcript ? await understandRequest(draft.transcript, draft.language).catch(() => draft) : draft;
        const task = createTaskFromDraft(read.goal ? read : draft);
        router.replace(`/task/${task.id}/summary`);
      }}
      onKeyboard={(transcript) => router.replace({ pathname: '/chat/[chatId]', params: { chatId: 'new', text: transcript } })}
      onClose={() => router.back()}
      onAttach={pickAttachment}
    />
  );
}
