import { useRouter } from 'expo-router';
import { VoiceAssistantScreen, createTaskFromDraft, pickAttachment } from '@/features/assistant';

/** 18 · Voice assistant (BM-016, Berfin). Figma frame: 18 · BM-016 · Voice assistant · Berfin */
export default function VoiceAssistantRoute() {
  const router = useRouter();
  return (
    <VoiceAssistantScreen
      onDone={(draft) => {
        const task = createTaskFromDraft(draft);
        router.replace(`/task/${task.id}/summary`);
      }}
      onKeyboard={(transcript) => router.replace({ pathname: '/chat/[chatId]', params: { chatId: 'new', text: transcript } })}
      onClose={() => router.back()}
      onAttach={pickAttachment}
    />
  );
}
