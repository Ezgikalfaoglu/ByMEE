import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, type Href } from 'expo-router';
import { listMyTasks } from '@/features/task-tools/data/myTasks.mock';
import { taskHref } from '@/features/task-tools/lib/myTasks';
import type { MyTask } from '@/features/task-tools/types';
import { formatMoney } from '@/utils/formatMoney';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { StateView, useToast } from '@/components';
import { useApp } from '../app-context';
import { StageHome } from '@/features/proactive/screens/StageScreens';
import { authService } from '../auth/auth-service';
import { emailIsValid, validateCode, validateCredentials, validateSignUp, type FormErrors } from '../auth/validation';
import { getVoiceAvailability } from '../voice/voice-service';
import { firstName, greeting, useProfile } from '../lib/greeting';
import { BackTitle, C, Chip, Field, go, Label, Mascot, Page, Primary, Social, styles, TextLink, translateErrors, type AuthKind } from '../components/ScreenParts';

export function HomeScreen() {
  const { language } = useApp(); const tr = language === 'tr'; const toast = useToast();
  const profile = useProfile();
  // The "Next step" card shows the first task that needs you (else the first running one) and opens it,
  // the same way its card on 20 · My tasks does. Read again when Home comes back into view.
  const [next, setNext] = useState<MyTask | null>(null);
  useFocusEffect(useCallback(() => {
    let live = true;
    listMyTasks().then(({ data }) => { if (live) setNext(data.find((t) => t.group === 'needs_you') ?? data.find((t) => t.group === 'running') ?? null); }, () => undefined);
    return () => { live = false; };
  }, []));
  const nextTitle = next ? (next.action === 'approve' ? (tr ? `Onayla: ${next.title.tr}` : `Approve: ${next.title.en}`) : next.action === 'answer' ? (tr ? `Yanıtla: ${next.title.tr}` : `Answer: ${next.title.en}`) : (tr ? next.title.tr : next.title.en)) : (tr ? 'Bekleyen görev yok' : 'Nothing needs you');
  // v3 (21 Dec): the stage. Beemy is the screen; "Other tasks" stays as one quiet line at the bottom.
  return (
    <StageHome
      deck
      footer={next ? (
        <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Diğer işler' : 'Other tasks'} onPress={() => router.push(taskHref(next) as Href)} style={styles.otherRow}>
          <Label color={C.muted} size={13} style={styles.flexOne}>{tr ? `Diğer işler · ${nextTitle}` : `Other tasks · ${nextTitle}`}</Label>
          <Ionicons name="chevron-forward" size={18} color={C.muted} />
        </Pressable>
      ) : null}
    />
  );
}

export default HomeScreen;
