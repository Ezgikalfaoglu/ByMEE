import { Stack, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback } from 'react';
import { colors } from '@/theme';
import { NotificationAndAutomationRulesScreen } from '@/features/start-profile';

/** 15 · Notification and automation rules (BM-050, Melike). Figma frame: 15 · BM-050 · Notification and automation rules · Melike */
export default function NotificationAndAutomationRulesRoute() {
  const navigation = useNavigation();
  useFocusEffect(useCallback(() => {
    const tabs = navigation.getParent();
    tabs?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tabs?.setOptions({ tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line } });
  }, [navigation]));
  return <><Stack.Screen options={{ headerShown: false }} /><NotificationAndAutomationRulesScreen /></>;
}
