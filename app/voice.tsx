import { useRouter } from 'expo-router';
import { VoiceAssistantScreen, createTaskFromDraft, pickAttachment } from '@/features/assistant';
import { understandRequest } from '@/features/assistant/lib/understoodFacts';

/** 18 · Voice assistant (BM-016, Berfin). Figma frame: 18 · BM-016 · Voice assistant · Berfin */
export default function VoiceAssistantRoute() {
  const router = useRouter();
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
