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
import { askingItems, useBrief } from '@/features/proactive/data/brief';
import { authService } from '../auth/auth-service';
import { emailIsValid, validateCode, validateCredentials, validateSignUp, type FormErrors } from '../auth/validation';
import { getVoiceAvailability } from '../voice/voice-service';
import { firstName, greeting, useProfile } from '../lib/greeting';
import { BackTitle, C, Chip, Field, go, Label, Mascot, Page, Primary, Social, styles, TextLink, translateErrors, type AuthKind } from '../components/ScreenParts';

export function HomeScreen() {
  const { language } = useApp(); const tr = language === 'tr';
  // 22 Dec audit: "Other tasks" follows the v5 Tasks tab (the helper cards), not the old sample list,
  // which still pointed at the Antalya hotel. It says how many things wait for you and opens Tasks.
  useBrief();
  const asking = askingItems().length;
  const line = asking === 0
    ? (tr ? 'Seni bekleyen bir şey yok' : 'Nothing is waiting for you')
    : tr ? `${asking} iş onayını bekliyor` : `${asking} ${asking === 1 ? 'thing waits' : 'things wait'} for your OK`;
  return (
    <StageHome
      deck
      footer={
        <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Diğer işler' : 'Other tasks'} onPress={() => router.push('/tasks' as Href)} style={styles.otherRow} testID="home-other">
          <Label color={C.muted} size={13} style={styles.flexOne}>{tr ? `Diğer işler · ${line}` : `Other tasks · ${line}`}</Label>
          <Ionicons name="chevron-forward" size={18} color={C.muted} />
        </Pressable>
      }
    />
  );
}

export default HomeScreen;
