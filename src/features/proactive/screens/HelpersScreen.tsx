import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, UIManager, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/components';
import { useApp } from '@/features/start-profile/app-context';
import { MINI } from '../components/minis';
import { GiveBar, SIDE, T } from '../components/SideStage';
import { isDemo } from '@/edition';
import { giveJob } from '../data/giveJob';
import { approveItem, guessHelper, jobUndone, taskIdFor, HELPERS, itemStatus, ITEMS, skipItem, undoItem, useBrief, type Helper } from '../data/brief';
import { cancelBooking, hotelById, ranking } from '../data/vacation';
import { useAgent } from '../useAgent';

if (Platform.OS === 'android') UIManager.setLayoutAnimationEnabledExperimental?.(true);

const ORDER: Helper[] = ['travel', 'love', 'work', 'personal', 'shopping'];

type Row = { id: string; kind: 'done' | 'asks' | 'off' | 'busy'; text: string; undo?: () => void; yes?: () => void; no?: () => void; open?: () => void };

/** Three little dots that breathe while a helper is on something. */
function Busy({ color }: { color: string }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: false }));
    a.start();
    return () => a.stop();
  }, [t]);
  return (
    <View style={{ flexDirection: 'row', gap: 3, width: 22, justifyContent: 'center' }}>
      {[0, 1, 2].map((i) => (
        <Animated.View key={i} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: color, opacity: t.interpolate({ inputRange: [0, (i + 0.5) / 3, 1], outputRange: [0.25, 1, 0.25] }) }} />
      ))}
    </View>
  );
}

function RoundIcon({ icon, label, onPress, bg, fg, id }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; bg: string; fg: string; id?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={({ pressed }) => [st.round, { backgroundColor: bg }, pressed && { transform: [{ scale: 0.92 }] }]} testID={id}>
      <Ionicons name={icon} size={17} color={fg} />
    </Pressable>
  );
}

/**
 * 20 · Tasks, v5.4 (22 Dec, Ezgi: "agentlar renklerine göre kartlara ayrılsın, detaya boğma").
 * Each helper Beemy is one coloured card in a wallet-like stack: its face, its name and one line.
 * Tap a card to open it: what that Beemy did (this is the old activity log), what it asks, what it is
 * on. The box at the bottom hands over a new job; Beemy gives it to the helper it fits.
 */
export function HelpersScreen() {
  const { language } = useApp();
  const tr = language === 'tr';
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const brief = useBrief();
  const agent = useAgent();
  const [open, setOpen] = useState<Helper | null>(isDemo ? 'travel' : null);
  const L = (b: { en: string; tr: string }) => (tr ? b.tr : b.en);

  const toggle = (h: Helper) => {
    LayoutAnimation.configureNext(LayoutAnimation.create(240, 'easeInEaseOut', 'opacity'));
    setOpen((o) => (o === h ? null : h));
  };

  const rows = (h: Helper): Row[] => {
    const out: Row[] = [];
    // The June holiday is part of the demo only (branch ezgi).
    if (h === 'travel' && isDemo) {
      const hotel = hotelById(agent.bookedId) ?? hotelById(agent.pickId) ?? ranking().pick;
      const name = hotel.name.split(' ').slice(0, 2).join(' ');
      if (agent.phase === 'working') out.push({ id: 'holiday', kind: 'busy', text: L(agent.current ?? { en: 'Planning your June holiday', tr: 'Haziran tatilini planlıyorum' }), open: () => router.push('/plan' as Href) });
      else if (agent.phase === 'ready') out.push({ id: 'holiday', kind: 'asks', text: tr ? `${name} hazır. Onaylar mısın?` : `${name} is ready. OK?`, open: () => router.push('/plan/decide' as Href) });
      else if (agent.phase === 'waiting_payment') out.push({ id: 'holiday', kind: 'asks', text: tr ? 'Ödeme onayını bekliyorum.' : 'Waiting for your payment OK.', open: () => router.push('/plan/decide' as Href) });
      else
        out.push({
          id: 'holiday',
          kind: 'done',
          text: tr ? `${name} rezerve edildi.` : `${name} is booked.`,
          open: () => router.push('/plan/decide' as Href),
          undo: agent.auto ? () => void cancelBooking().then((ok) => ok && toast(tr ? 'Ücretsiz iptal ettim.' : 'Cancelled at no cost.')) : undefined,
        });
    }
    for (const i of ITEMS.filter((x) => x.helper === h)) {
      const s = itemStatus(i);
      if (s === 'done') out.push({ id: i.id, kind: 'done', text: L(i.done), undo: () => { undoItem(i.id); toast(tr ? 'Geri aldım.' : 'Undone.'); } });
      else if (s === 'asks') out.push({ id: i.id, kind: 'asks', text: L(i.ask), yes: () => approveItem(i.id), no: () => skipItem(i.id) });
      else out.push({ id: i.id, kind: 'off', text: s === 'undone' ? (tr ? 'Geri aldım.' : 'Undone.') : tr ? 'Geçtin.' : 'Skipped.' });
    }
    brief.tasks.forEach((t, n) => {
      if (guessHelper(t) !== h) return;
      const taskId = taskIdFor(t);
      const kind: Row['kind'] = jobUndone(taskId) ? 'off' : taskId && isDemo ? 'done' : 'busy';
      out.push({ id: `task-${n}`, kind, text: t.replace(/^(Tatil|Holiday):\s*/, ''), open: taskId ? () => router.push(`/task/${taskId}/done` as Href) : undefined });
    });
    return out;
  };

  const give = (text: string) => {
    const h = guessHelper(text);
    const id = giveJob(text, tr ? 'tr' : 'en');
    // 22 Dec (Hakan Hoca): no questions; the job opens already done, to edit if you want.
    if (id) {
      setOpen(h);
      router.push(`/task/${id}/done` as Href);
      return;
    }
    LayoutAnimation.configureNext(LayoutAnimation.create(260, 'easeInEaseOut', 'opacity'));
    setOpen(h);
    toast(tr ? `${HELPERS[h].name.tr} üstlendi.` : `${HELPERS[h].name.en} is on it.`);
  };

  return (
    <View style={[st.root, { paddingTop: insets.top + 14 }]} testID="helpers">
      <T f="bold" size={23} lh={1.15} color={SIDE.night} style={{ paddingHorizontal: 18, marginBottom: 14 }}>{tr ? 'Beemy’lerin' : 'Your Beemys'}</T>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 110 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {ORDER.map((h, idx) => {
          const helper = HELPERS[h];
          const c = MINI[helper.color];
          const list = rows(h);
          const head = list.find((r) => r.kind === 'asks') ?? list.find((r) => r.kind === 'busy') ?? list[0];
          const waiting = list.filter((r) => r.kind === 'asks').length;
          const busy = list.some((r) => r.kind === 'busy');
          const isOpen = open === h;
          return (
            <View key={h} style={[st.card, { backgroundColor: c.main, marginTop: idx === 0 ? 0 : -18, zIndex: idx }, isOpen && st.cardOpen]} testID={`helper-${h}`}>
              <View style={st.blobA} pointerEvents="none" />
              <View style={st.blobB} pointerEvents="none" />
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} accessibilityLabel={L(helper.name)} onPress={() => toggle(h)} style={st.head} testID={`helper-open-${h}`}>
                <View style={st.faceRing}><Image source={c.src} style={st.face} accessibilityIgnoresInvertColors /></View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T f="bold" size={16} color="#FFFFFF">{L(helper.name)}</T>
                  {!isOpen ? <T f="medium" size={13} color="#FFFFFFD9" lh={1.25} lines={1}>{head ? head.text : tr ? 'Henüz bir iş yok' : 'Nothing yet'}</T> : null}
                </View>
                {waiting ? (
                  <View style={st.badge}><T f="bold" size={12} color={c.ink} lh={1.2}>{waiting}</T></View>
                ) : busy ? (
                  <Busy color="#FFFFFF" />
                ) : head ? (
                  <Ionicons name="checkmark-circle" size={22} color="#FFFFFFCC" />
                ) : null}
              </Pressable>
              {isOpen ? (
                <View style={st.body}>
                  {!list.length ? <T f="medium" size={14} color="#FFFFFFD9">{tr ? 'Bu Beemy’ye henüz bir iş vermedin. Alttaki kutuya yazman yeterli.' : 'You haven’t given this Beemy a job yet. Type one in the box below.'}</T> : null}
                  {list.map((r) => (
                    <Pressable key={r.id} disabled={!r.open} onPress={r.open} style={[st.row, r.kind === 'off' && { opacity: 0.55 }]} testID={`helper-row-${r.id}-${r.kind}`}>
                      <View style={[st.mark, { backgroundColor: r.kind === 'asks' ? c.bg : '#FFFFFF33' }]}>
                        {r.kind === 'done' ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : r.kind === 'asks' ? <T f="bold" size={13} color={c.ink} lh={1.1}>?</T> : r.kind === 'busy' ? <Busy color="#FFFFFF" /> : <Ionicons name="remove" size={14} color="#FFFFFF" />}
                      </View>
                      <T f="semibold" size={14} lh={1.3} color="#FFFFFF" style={{ flex: 1 }}>{r.text}</T>
                      {r.undo ? <RoundIcon icon="arrow-undo" label={tr ? 'Geri al' : 'Undo'} onPress={r.undo} bg="#FFFFFF33" fg="#FFFFFF" id={`helper-undo-${r.id}`} /> : null}
                      {r.yes ? <RoundIcon icon="checkmark" label={tr ? 'Yap' : 'Do it'} onPress={r.yes} bg="#FFFFFF" fg={c.main} id={`helper-yes-${r.id}`} /> : null}
                      {r.no ? <RoundIcon icon="close" label={tr ? 'Geç' : 'Skip'} onPress={r.no} bg="#FFFFFF33" fg="#FFFFFF" id={`helper-no-${r.id}`} /> : null}
                      {r.open && !r.undo ? <Ionicons name="chevron-forward" size={18} color="#FFFFFFB3" /> : null}
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
      <View style={[st.bottom, { paddingBottom: insets.bottom + 14 }]} pointerEvents="box-none">
        <GiveBar placeholder={tr ? 'Beemy’ye bir iş ver…' : 'Give Beemy a job…'} onGive={give} testID="helpers-give" />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FBFAFF' },
  card: { borderRadius: 26, overflow: 'hidden', paddingBottom: 30, elevation: 4, shadowColor: '#2A2470', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: -2 } },
  cardOpen: { paddingBottom: 34 },
  blobA: { position: 'absolute', right: -40, top: -50, width: 150, height: 150, borderRadius: 75, backgroundColor: '#FFFFFF1F' },
  blobB: { position: 'absolute', right: 60, bottom: -70, width: 120, height: 120, borderRadius: 60, backgroundColor: '#FFFFFF14' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 16 },
  faceRing: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  face: { width: 44, height: 44, borderRadius: 22 },
  badge: { minWidth: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  body: { paddingHorizontal: 16, paddingTop: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF1F', borderRadius: 18, padding: 10 },
  mark: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  bottom: { position: 'absolute', left: 14, right: 14, bottom: 0 },
});
