import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { TypeModeScreen, createTaskFromDraft, pickAttachment } from '@/features/assistant';

/** 19 · Type mode (BM-024, Berfin). Figma frame: 19 · BM-024 · Type mode · Berfin */
export default function TypeModeRoute() {
  const router = useRouter();
  const { chatId = 'demo', text } = useLocalSearchParams<{ chatId: string; text?: string }>();
  const [refreshKey, setRefreshKey] = useState(0);
  useFocusEffect(useCallback(() => setRefreshKey((k) => k + 1), []));
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <TypeModeScreen
        chatId={chatId}
        refreshKey={refreshKey}
        initialText={typeof text === 'string' ? text : ''}
        onBack={() => router.back()}
        onMic={() => router.replace('/voice')}
        onNeedsApproval={(actionId) =>
          router.push({ pathname: '/task/[id]/approve-payment', params: { id: chatId, actionId } })
        }
        onBooked={() => router.push(`/task/${chatId}/done`)}
        onStartTask={(draft) => {
          const task = createTaskFromDraft(draft);
          router.push(`/task/${task.id}/done`);
        }}
        onAttach={pickAttachment}
      />
    </>
  );
}
