import { Stack, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback } from 'react';
import { colors } from '@/theme';
import { WhatILearnedScreen } from '@/features/start-profile';

/** 12 · What I learned (BM-039, Melike). Figma frame: 12 · BM-039 · What I learned · Melike */
export default function WhatILearnedRoute() {
  const navigation = useNavigation();
  useFocusEffect(useCallback(() => {
    const tabs = navigation.getParent();
    tabs?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tabs?.setOptions({ tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line } });
  }, [navigation]));
  return <><Stack.Screen options={{ headerShown: false }} /><WhatILearnedScreen /></>;
}
