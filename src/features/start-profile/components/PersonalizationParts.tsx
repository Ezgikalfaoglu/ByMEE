import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { fonts } from '@/theme';
import { useApp } from '../app-context';
import { C, Page } from './ScreenParts';

// Web tabs support the standard arrow/Home/End focus keys. Enter or Space activates.
export const webTabKeyboardProps = Platform.OS === 'web' ? {
  onKeyDown: (raw: unknown) => {
    const event = raw as { key: string; currentTarget: HTMLElement; preventDefault: () => void };
    const tabs = Array.from(event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="tab"]') ?? []);
    const index = tabs.indexOf(event.currentTarget);
    if (index < 0) return;
    const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
    if (next >= 0) { event.preventDefault(); tabs[next]?.focus(); }
  },
} : {};

export function DetailPage({ children, scroll = true, dark = false, statusBarStyle }: { children: React.ReactNode; scroll?: boolean; dark?: boolean; statusBarStyle?: 'light' | 'dark' }) {
  return <Page scroll={scroll} dark={dark} statusBarStyle={statusBarStyle}>{children}</Page>;
}

type DetailMascot = 'learned' | 'sources' | 'settings' | 'for-you' | 'rules' | 'decision-twin';
const mascotArtwork = {
  learned: require('../assets/mascot-learned-figma.png'),
  sources: require('../assets/mascot-sources-figma.png'),
  settings: require('../assets/mascot-settings-figma.png'),
  'for-you': require('../assets/mascot-for-you-figma.png'),
  rules: require('../assets/mascot-rules-figma.png'),
  'decision-twin': require('../assets/mascot-decision-twin-figma.png'),
} as const;
const mascotSizes: Record<DetailMascot, number> = { learned: 120, sources: 110, settings: 100, 'for-you': 130, rules: 120, 'decision-twin': 140 };

export function DetailHeader({ title, heading, note, tint = C.lavender, mascot, height = 230, noteTop = 200, mascotTop = 96, mascotWidth, backHref = '/profile', mascotLabel = '', dark = false, flexibleHeading = false, flexibleNote = false }: { title: string; heading: string; note?: string; tint?: string; mascot: DetailMascot; height?: number; noteTop?: number; mascotTop?: number; mascotWidth?: number; backHref?: '/profile' | '/home'; mascotLabel?: string; dark?: boolean; flexibleHeading?: boolean; flexibleNote?: boolean }) {
  const { language } = useApp();
  const back = language === 'tr' ? 'Geri' : 'Back';
  return (
    <View style={[s.hero, { height, backgroundColor: dark ? C.night : tint }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={back} hitSlop={8} onPress={() => router.canGoBack() ? router.back() : router.replace(backHref as never)} style={[s.back, dark && s.backDark]}>
        <Ionicons name="chevron-back" size={20} color={dark ? C.white : C.ink} />
      </Pressable>
      <AppText accessibilityRole="header" style={[s.navTitle, { color: dark ? C.white : C.ink }]}>{title}</AppText>
      <AppText accessibilityRole="header" style={[s.heading, { color: dark ? C.white : C.ink }, flexibleHeading ? { right: (mascotWidth ?? mascotSizes[mascot]) + 36, flexShrink: 1 } : { maxWidth: 230 }]}>{heading}</AppText>
      {note ? <AppText style={[s.note, { top: noteTop, color: dark ? '#D9D5FF' : C.muted }, flexibleNote ? { right: 24, flexShrink: 1 } : { maxWidth: 220 }]}>{note}</AppText> : null}
      <Image source={mascotArtwork[mascot]} resizeMode="contain" accessible={mascotLabel !== ''} accessibilityLabel={mascotLabel || undefined} style={[s.mascot, { top: mascotTop, width: mascotWidth ?? mascotSizes[mascot], height: (mascotWidth ?? mascotSizes[mascot]) * 0.875 }]} />
    </View>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return <AppText accessibilityRole="header" style={s.section}>{children}</AppText>;
}

export const detailStyles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 20, gap: 12 },
  card: { backgroundColor: C.white, borderRadius: 24, padding: 18 },
  divider: { height: 1, backgroundColor: C.line },
  row: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 36, height: 36, borderRadius: 14, backgroundColor: C.lavender, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  pill: { borderRadius: 20, backgroundColor: '#E4F6EF', paddingHorizontal: 10, paddingVertical: 5 },
  pressed: { opacity: 0.76 },
});

const s = StyleSheet.create({
  hero: { width: '100%', borderBottomLeftRadius: 44, borderBottomRightRadius: 44, paddingTop: 56, paddingHorizontal: 24, overflow: 'hidden' },
  back: { position: 'absolute', left: 20, top: 56, width: 44, height: 44, borderRadius: 22, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  backDark: { backgroundColor: '#FFFFFF24' },
  navTitle: { marginLeft: 52, marginTop: 11, fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  heading: { position: 'absolute', left: 24, top: 124, fontFamily: fonts.bold, fontSize: 30, lineHeight: 34, letterSpacing: -0.6 },
  note: { position: 'absolute', left: 24, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  mascot: { position: 'absolute', right: 18, top: 96 },
  section: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: C.muted },
});
