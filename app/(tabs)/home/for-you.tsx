import { Stack, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback } from 'react';
import { colors } from '@/theme';
import { ForYouScreen } from '@/features/start-profile';

/** 10 · For you (BM-049, Melike). Figma frame: 10 · BM-049 · For you · Melike */
export default function ForYouRoute() {
  const navigation = useNavigation();
  useFocusEffect(useCallback(() => {
    const tabs = navigation.getParent();
    tabs?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tabs?.setOptions({ tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line } });
  }, [navigation]));
  return <><Stack.Screen options={{ headerShown: false }} /><ForYouScreen /></>;
}
