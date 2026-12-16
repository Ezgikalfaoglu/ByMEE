import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { TypeModeScreen, createTaskFromDraft, pickAttachment } from '@/features/assistant';

/** 19 · Type mode (BM-024, Berfin). Figma frame: 19 · BM-024 · Type mode · Berfin */
export default function TypeModeRoute() {
  const router = useRouter();
  const { chatId = 'demo', text } = useLocalSearchParams<{ chatId: string; text?: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <TypeModeScreen
        chatId={chatId}
        initialText={typeof text === 'string' ? text : ''}
        onBack={() => router.back()}
        onMic={() => router.replace('/voice')}
        onNeedsApproval={(actionId) =>
          router.push({ pathname: '/task/[id]/approve-payment', params: { id: chatId, actionId } })
        }
        onBooked={() => router.push(`/task/${chatId}`)}
        onStartTask={(draft) => {
          const task = createTaskFromDraft(draft);
          router.push(`/task/${task.id}/summary`);
        }}
        onAttach={pickAttachment}
      />
    </>
  );
}
