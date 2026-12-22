import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { fonts } from '@/theme';
import { MINI, type MiniColor } from './minis';

/**
 * The look of the new design (22 Dec, Ezgi: "o ekranları tamamen değiştirmeli, yeni tasarıma uyarlamalıyız"):
 * one coloured helper card like on Tasks, with the helper's face, white text and soft round shapes,
 * on the light page. The new-task screen and the "how much can I do alone" screen are built from it.
 */
export const PAGE = { bg: '#FBFAFF', ink: '#1B1530', sub: '#5F5A78', night: '#2A2470', violet: '#6A4BF0', line: '#D9D3F5' } as const;

export function Tx({ children, style, f = 'semibold', size = 15, color = '#FFFFFF', lh = 1.3, lines }: { children: ReactNode; style?: TextStyle; f?: keyof typeof fonts; size?: number; color?: string; lh?: number; lines?: number }) {
  return <Text numberOfLines={lines} style={[{ fontFamily: fonts[f], fontSize: size, lineHeight: Math.round(size * lh), color }, style]}>{children}</Text>;
}

/** Back button and a small title over the page. */
export function TopBar({ title, backLabel, onBack }: { title: string; backLabel: string; onBack: () => void }) {
  return (
    <View style={st.top}>
      <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={backLabel} hitSlop={8} style={st.back}>
        <Ionicons name="chevron-back" size={20} color={PAGE.ink} />
      </Pressable>
      <Tx f="semibold" size={15} color={PAGE.sub} lines={1} style={{ flex: 1 }}>{title}</Tx>
    </View>
  );
}

/** The coloured card: face, name, one small line, then whatever the screen puts in it. */
export function HelperCard({ color, name, line, children, testID }: { color: MiniColor; name: string; line?: string; children?: ReactNode; testID?: string }) {
  const c = MINI[color];
  return (
    <View style={[st.card, { backgroundColor: c.main }]} testID={testID}>
      <View style={st.blobA} pointerEvents="none" />
      <View style={st.blobB} pointerEvents="none" />
      <View style={st.head}>
        <View style={st.faceRing}><Image source={c.src} style={st.face} accessibilityIgnoresInvertColors /></View>
        <View style={{ flex: 1, gap: 1 }}>
          <Tx f="bold" size={16}>{name}</Tx>
          {line ? <Tx f="medium" size={13} color="#FFFFFFD9" lines={2}>{line}</Tx> : null}
        </View>
      </View>
      {children}
    </View>
  );
}

/** The big dark pill at the bottom (start, save). */
export function MainPill({ label, onPress, disabled, busy, testID }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean; testID?: string }) {
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [st.pill, off && { opacity: 0.45 }, pressed && { transform: [{ scale: 0.98 }] }]}
      testID={testID}
    >
      <Tx f="bold" size={16}>{label}</Tx>
    </Pressable>
  );
}

export const cardSt = StyleSheet.create({
  /** A white see-through row or chip inside the card. */
  glass: { backgroundColor: '#FFFFFF26', borderRadius: 18 },
});

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', shadowColor: '#2A2470', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  card: { borderRadius: 28, overflow: 'hidden', padding: 18, gap: 16, elevation: 4, shadowColor: '#2A2470', shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  blobA: { position: 'absolute', right: -40, top: -50, width: 170, height: 170, borderRadius: 85, backgroundColor: '#FFFFFF1F' },
  blobB: { position: 'absolute', left: -50, bottom: -80, width: 160, height: 160, borderRadius: 80, backgroundColor: '#FFFFFF14' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  faceRing: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  face: { width: 44, height: 44, borderRadius: 22 },
  pill: { flex: 1, minHeight: 56, borderRadius: 28, backgroundColor: PAGE.night, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
});
