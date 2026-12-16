import { Stack, useFocusEffect, useNavigation, useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';
import { colors } from '@/theme';
import { PERMISSIONS_LOG_ID, PermissionsAndApprovalRulesScreen } from '@/features/task-tools';

/** 50 · Permissions and approval rules (BM-072, Eda). Figma frame: 50 · BM-072 · Permissions and approval rules · Eda */
export default function PermissionsAndApprovalRulesRoute() {
  const router = useRouter();
  const navigation = useNavigation();
  // Full screen like the other Profile pages: no tab bar here.
  useFocusEffect(
    useCallback(() => {
      const tabs = navigation.getParent();
      tabs?.setOptions({ tabBarStyle: { display: 'none' } });
      return () => tabs?.setOptions({ tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line } });
    }, [navigation]),
  );
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <PermissionsAndApprovalRulesScreen
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile' as Href))}
        onHistory={() => router.push({ pathname: '/log', params: { taskId: PERMISSIONS_LOG_ID } } as unknown as Href)}
      />
    </>
  );
}
