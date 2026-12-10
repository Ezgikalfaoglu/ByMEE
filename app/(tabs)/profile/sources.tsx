import { Stack, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback } from 'react';
import { colors } from '@/theme';
import { ConnectedSourcesScreen } from '@/features/start-profile';

/** 14 · Connected sources (BM-040, Melike). Figma frame: 14 · BM-040 · Connected sources · Melike */
export default function ConnectedSourcesRoute() {
  const navigation = useNavigation();
  useFocusEffect(useCallback(() => {
    const tabs = navigation.getParent();
    tabs?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tabs?.setOptions({ tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line } });
  }, [navigation]));
  return <><Stack.Screen options={{ headerShown: false }} /><ConnectedSourcesScreen /></>;
}
