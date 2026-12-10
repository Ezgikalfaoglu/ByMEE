import { Stack, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback } from 'react';
import { colors } from '@/theme';
import { SettingsAndAccountScreen } from '@/features/start-profile';

/** 16 · Settings and account (BM-041, Melike). Figma frame: 16 · BM-041 · Settings and account · Melike */
export default function SettingsAndAccountRoute() {
  const navigation = useNavigation();
  useFocusEffect(useCallback(() => {
    const tabs = navigation.getParent();
    tabs?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tabs?.setOptions({ tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line } });
  }, [navigation]));
  return <><Stack.Screen options={{ headerShown: false }} /><SettingsAndAccountScreen /></>;
}
