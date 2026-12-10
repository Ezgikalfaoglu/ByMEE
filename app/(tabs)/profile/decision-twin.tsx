import { Stack, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback } from 'react';
import { colors } from '@/theme';
import { DecisionTwinScreen } from '@/features/start-profile';

/** 13 · Decision twin (BM-051, Melike). Figma frame: 13 · BM-051 · Decision twin · Melike */
export default function DecisionTwinRoute() {
  const navigation = useNavigation();
  useFocusEffect(useCallback(() => {
    const tabs = navigation.getParent();
    tabs?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tabs?.setOptions({ tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line } });
  }, [navigation]));
  return <><Stack.Screen options={{ headerShown: false }} /><DecisionTwinScreen /></>;
}
