/**
 * The bottom of Home: notes Beemy left while you were away (17 Dec), each a
 * tappable bubble that opens a chat with Beemy about it. Demo data only.
 */
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { getBeemyFeed, type FeedTone } from '@/features/assistant/data/beemyFeed.mock';
import type { Lang } from '@/types/common';
import { C, Label } from './ScreenParts';

const DOT: Record<FeedTone, string> = { done: '#1F9D6B', money: C.amber, mail: C.violet, calendar: '#3D7BFA' };
const ICON: Record<FeedTone, 'checkmark-done' | 'card-outline' | 'mail-outline' | 'calendar-outline'> = {
  done: 'checkmark-done',
  money: 'card-outline',
  mail: 'mail-outline',
  calendar: 'calendar-outline',
};

export function BeemyFeed({ lang }: { lang: Lang }) {
  const tr = lang === 'tr';
  const items = getBeemyFeed(lang);
  return (
    <View style={styles.wrap} testID="beemy-feed">
      <View style={styles.head}>
        <View style={styles.avatar}>
          <Label color={C.white} size={13} weight="700">B</Label>
        </View>
        <View style={styles.flexOne}>
          <Label size={17} weight="700">{tr ? 'Beemy’den notlar' : 'From Beemy'}</Label>
          <Label color={C.muted} size={12}>{tr ? 'Dokun, birlikte halledelim' : 'Tap one and we sort it out together'}</Label>
        </View>
        <View style={styles.live}>
          <View style={styles.liveDot} />
          <Label color={C.night} size={11} weight="700">{tr ? 'Canlı' : 'Live'}</Label>
        </View>
      </View>
      {items.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          accessibilityLabel={`${item.title}. ${item.text}`}
          onPress={() => router.push({ pathname: '/chat/[chatId]', params: { chatId: item.chatId } })}
          style={({ pressed }) => [styles.bubble, pressed && styles.pressed]}
          testID={`feed-${item.id}`}
        >
          <View style={[styles.icon, { backgroundColor: `${DOT[item.tone]}1A` }]}>
            <Ionicons name={ICON[item.tone]} size={18} color={DOT[item.tone]} />
          </View>
          <View style={styles.flexOne}>
            <View style={styles.titleRow}>
              <View style={[styles.dot, { backgroundColor: DOT[item.tone] }]} />
              <Label size={14} weight="700" style={styles.flexOne}>{item.title}</Label>
              <Label color={C.muted} size={11}>{item.when}</Label>
            </View>
            <Label color={C.ink} size={13} weight="400">{item.text}</Label>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.muted} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 28, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center' },
  live: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.lavender, borderRadius: 12, paddingVertical: 5, paddingHorizontal: 9 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#1F9D6B' },
  bubble: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.white, borderRadius: 22, borderTopLeftRadius: 6, borderWidth: 1, borderColor: C.line, padding: 14 },
  pressed: { opacity: 0.8 },
  icon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  flexOne: { flex: 1 },
});
