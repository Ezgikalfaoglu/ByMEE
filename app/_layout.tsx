import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Baloo2_700Bold, Baloo2_800ExtraBold } from '@expo-google-fonts/baloo-2';
import { Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/components';
import { I18nProvider, useI18n } from '@/i18n';
import { colors } from '@/theme';
import { AppProvider } from '@/features/start-profile/app-context';
import { connectPermissions } from '@/features/task-tools/data/permissions.mock';
import { connectEvaluationSummary } from '@/features/task-tools/data/evaluationSource';
import { restoreLiveMode } from '@/features/start-profile/lib/liveMode';
import { connectDeviceStorage } from '@/storage/deviceStorage';
import { VoiceBar } from '@/features/proactive/components/VoiceBar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectJobStorage, restoreJobs } from '@/features/proactive/data/giveJob';

// BM-006: language and "setup completed" are kept on the phone (AsyncStorage), before anything reads them.
connectDeviceStorage();
// BM-072: the executor reads the user's global permissions (50) for new actions; research runs never do.
connectPermissions();
connectEvaluationSummary();
// BM-090: a live session saved on this device (Settings → Live mode) is used again while it is valid.
void restoreLiveMode();
// Audit 22 Dec (BM-114): the jobs you gave come back after a reload.
connectJobStorage(AsyncStorage);
void restoreJobs();
SplashScreen.preventAutoHideAsync();

/**
 * Root layout (project setup by Ezgi, navigation by Eda in BM-006).
 * Route list: docs/screens.md
 * - onboarding: 01, 02, 07, 08 and auth: 03–06 (no tab bar)
 * - (tabs): Home 09–10, Tasks 20, Log 45–46, Profile 11–16 and 50
 * - voice: 18 (full screen), chat/[chatId]: 19
 * - task/[id]: task flow 21–22, 35–44 (Berfin) and 24–26, 28 (Eda)
 * - agents 23, watch 27, inbox 29–31, workflows 47–49
 * - research: 17, 32–34, 51 (no tab bar)
*/
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    // Beemy v3 (21 Dec): a rounded, friendly face for Beemy's own screens (Home stage, messages).
    Baloo2_700Bold,
    Baloo2_800ExtraBold,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
  });

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <I18nProvider>
        <AppProvider>
          <ToastProvider>
            <StatusBar style="dark" />
            <RootStack />
            {/* 22 Dec: Beemy's voice bar on top of every screen (listen, mute, talk at the same time). */}
            <VoiceBar />
          </ToastProvider>
        </AppProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}

/** Waits for the saved language (BM-006) before the splash screen hides. */
function RootStack() {
  const { ready } = useI18n();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="start" />
      <Stack.Screen name="auth" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="voice" options={{ presentation: 'fullScreenModal' }} />
      <Stack.Screen name="chat" />
      <Stack.Screen name="task" />
      <Stack.Screen name="agents" options={{ headerShown: true, title: '', headerShadowVisible: false }} />
      <Stack.Screen name="watch" options={{ headerShown: true, title: '', headerShadowVisible: false }} />
      <Stack.Screen name="inbox" />
      <Stack.Screen name="workflows" />
      <Stack.Screen name="research" />
    </Stack>
  );
}
