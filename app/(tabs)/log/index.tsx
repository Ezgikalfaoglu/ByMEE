import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityLogScreen } from '@/features/authority';

/** 45 · Activity log (BM-070, Berfin). Figma frame: 45 · BM-070 · Activity log · Berfin */
export default function ActivityLogRoute() {
  const router = useRouter();
  const { taskId, agent } = useLocalSearchParams<{ taskId?: string; agent?: string }>();
  return (
    <ActivityLogScreen
      taskId={taskId ?? null}
      agent={agent ?? null}
      onEntry={(entryId) => router.push({ pathname: '/log/[entryId]', params: { entryId } })}
    />
  );
}
