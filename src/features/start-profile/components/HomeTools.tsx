import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { C, Label } from './ScreenParts';

/**
 * Profile (moved from 09 · Home on 21 Dec, to keep Home to one card): the way into Beemy's tools (Eda's test, 17 Dec: 27–31 were reachable only by typing the
 * address on the web). Inbox (29, and its replies 30), message search (31), price watch (27) and
 * offers (28). Added under the stats; the rest of Home stays as designed.
 */
const TOOLS: Array<{ href: string; icon: keyof typeof Ionicons.glyphMap; en: string; tr: string }> = [
  { href: '/inbox', icon: 'mail-outline', en: 'Inbox', tr: 'Gelen kutusu' },
  { href: '/inbox/search', icon: 'search-outline', en: 'Search mail', tr: 'Mesaj ara' },
  { href: '/watch', icon: 'trending-down-outline', en: 'Price watch', tr: 'Fiyat takibi' },
  { href: '/task/demo/offers', icon: 'pricetags-outline', en: 'Offers', tr: 'Teklifler' },
];

export function HomeTools({ tr }: { tr: boolean }) {
  return (
    <View style={s.wrap} testID="home-tools">
      <Label size={15} weight="700">{tr ? 'Araçlar' : 'Tools'}</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
        {TOOLS.map((tool) => (
          <Pressable
            key={tool.href}
            accessibilityRole="button"
            accessibilityLabel={tr ? tool.tr : tool.en}
            onPress={() => router.push(tool.href as Href)}
            style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name={tool.icon} size={18} color={C.night} />
            <Label size={13} weight="700">{tr ? tool.tr : tool.en}</Label>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 8 },
  row: { gap: 8, paddingRight: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.white, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 10 },
});
