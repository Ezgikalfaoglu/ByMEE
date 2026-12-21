import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/components';
import { useApp } from '@/features/start-profile/app-context';
import { C } from '@/features/start-profile/components/ScreenParts';
import { firstName, greeting, useProfile } from '@/features/start-profile/lib/greeting';
import { fonts } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';
import { TalkingBeemy } from '../components/TalkingBeemy';
import { approveItem, askingItems, doneItems, ITEMS, itemStatus, skipItem, undoItem, useBrief } from '../data/brief';
import { BUDGET, cancelBooking, cancelDay, hotelById, LEAVE, priceNow, ranking, type AgentState } from '../data/vacation';
import { briefLine, inPlace, say } from '../speech';
import { useAgent } from '../useAgent';

/**
 * Beemy v3 (21 Dec, Ezgi: "it still smells of AI"). After looking at apps people stay attached to
 * (Duolingo's Duo, Finch's bird): the character is the screen, not a sticker in the corner. It speaks
 * in first person, one sentence at a time, and the buttons are answers to what it said.
 * Home is the stage (Beemy big, one speech bubble, one answer); tapping Beemy opens its messages.
 */

const NIGHT = '#2A2470';
const INK = '#1B1530';
const SUB = '#4A4566';

function T({ children, style, f = 'roundText', size = 16, color = INK, lh = 1.35 }: { children: React.ReactNode; style?: TextStyle; f?: keyof typeof fonts; size?: number; color?: string; lh?: number }) {
  return <Text style={[{ fontFamily: fonts[f], fontSize: size, lineHeight: Math.round(size * lh), color }, style]}>{children}</Text>;
}

/** What Beemy says in the bubble on Home: one sentence, then one short line. */
export function stageLine(agent: AgentState, tr: boolean): { title: string; sub: string } {
  const h = hotelById(agent.bookedId) ?? hotelById(agent.pickId) ?? ranking().pick;
  const place = tr ? inPlace(h.place.tr) : `in ${h.place.en}`;
  if (agent.phase === 'working') {
    return { title: tr ? 'Haziran tatilin için çalışıyorum.' : "I'm working on your June holiday.", sub: tr ? `İznin onaylandı, ben de başladım. Şu an: ${agent.current?.tr ?? ''}` : `Your leave was approved, so I started. Now: ${agent.current?.en ?? ''}` };
  }
  if (agent.phase === 'booked' && agent.auto) {
    const until = cancelDay(h, tr ? 'tr' : 'en');
    return { title: tr ? `${place} otelini ayırdım.` : `I booked your hotel ${place}.`, sub: until ? (tr ? `Beğenmezsen ${until} tarihine kadar ücretsiz geri alırım.` : `If you don't like it, I can undo it for free until ${until}.`) : '' };
  }
  if (agent.phase === 'booked') return { title: tr ? 'Tatilin hazır.' : 'Your holiday is set.', sub: tr ? `${h.name}. Takvimine ekledim.` : `${h.name}. It's in your calendar.` };
  if (agent.phase === 'waiting_payment') return { title: tr ? 'Ödeme onayını bekliyorum.' : 'Waiting for your payment OK.', sub: tr ? 'Onaylayınca rezerve edip takvimine eklerim.' : "Once you OK it, I'll book it and add it to your calendar." };
  return { title: tr ? `${place} sana uygun bir otel buldum.` : `I found a hotel ${place} that fits you.`, sub: tr ? 'Fiyatı da düştü. Bir bakar mısın?' : 'The price dropped too. Take a look?' };
}

/** Why this hotel, in Beemy's words (the "Why this hotel?" answer). */
export function whyLine(agent: AgentState, tr: boolean): string {
  const h = hotelById(agent.bookedId) ?? hotelById(agent.pickId) ?? ranking().pick;
  const reasons = [h.seaView && (tr ? 'deniz manzaralı' : 'it has a sea view'), h.freeCancelUntil && (tr ? 'ücretsiz iptal var' : 'it is free to cancel'), h.transport.direct && (tr ? 'direkt uçuşla gidiyorsun' : 'you fly direct')].filter(Boolean) as string[];
  const under = BUDGET - priceNow(h);
  const drop = h.prices[0] - priceNow(h);
  return tr
    ? `Çünkü ${reasons.join(', ')}. Bütçenin ${formatMoney(under)} altında${drop > 0 ? `, fiyatı da ${formatMoney(drop)} düştü` : ''}. Seçtiğin yerler arasında en çok senin istediklerine uyan buydu.`
    : `Because ${reasons.join(', ')}. It is ${formatMoney(under)} under your budget${drop > 0 ? ` and the price dropped by ${formatMoney(drop)}` : ''}. Of the places you liked, it matched what you want best.`;
}

function useHello(tr: boolean) {
  const profile = useProfile();
  return `${greeting(new Date().getHours(), tr)}, ${firstName(profile.name)}`;
}

/** 09 · Home, v3: the stage. */
export function StageHome({ footer }: { footer?: React.ReactNode }) {
  const { language } = useApp();
  const tr = language === 'tr';
  const toast = useToast();
  const agent = useAgent();
  useBrief();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const hello = useHello(tr);
  const spoken = useRef<string | null>(null);
  useEffect(() => {
    if ((agent.phase === 'ready' || agent.phase === 'booked') && spoken.current !== agent.phase) {
      spoken.current = agent.phase;
      void say(briefLine(agent, tr, hello), tr);
    }
  }, [agent, tr, hello]);

  const line = stageLine(agent, tr);
  const done = doneItems().length + (agent.phase === 'booked' ? 1 : 0);
  const mascot = Math.max(210, Math.min(width - 56, height * 0.36, 360));
  const open = () => router.push('/beemy' as Href);
  const primary =
    agent.phase === 'working'
      ? { label: tr ? 'Ne yaptığını gör' : 'See what I’m doing', go: () => router.push('/plan' as Href) }
      : agent.phase === 'booked' && agent.auto
        ? { label: tr ? 'Harika, kalsın' : 'Great, keep it', go: () => toast(tr ? 'Süper! İyi tatiller dilerim.' : 'Lovely! Have a great holiday.') }
        : agent.phase === 'booked'
          ? { label: tr ? 'Beemy’nin mesajları' : 'Beemy’s messages', go: open }
          : { label: tr ? 'Kararı gör' : 'See the choice', go: () => router.push('/plan/decide' as Href) };
  const secondary =
    agent.phase === 'booked' && agent.auto
      ? { label: tr ? 'Geri al' : 'Undo', go: () => void cancelBooking().then((ok) => ok && toast(tr ? 'Ücretsiz iptal ettim. Karar sende.' : 'Cancelled at no cost. Your call now.')), id: 'stage-undo' }
      : { label: tr ? 'Beemy’ye yaz' : 'Message Beemy', go: open, id: 'stage-message' };

  return (
    <View style={[st.stage, { paddingTop: insets.top + 14 }]} testID="stage">
      <View style={st.top}>
        <T f="display" size={28} color={C.white} lh={1.1}>Beemy</T>
        <View style={st.pill}><T f="round" size={13} color="#EEEBFF">{done ? (tr ? `Bugün ${done} iş bitti` : `${done} done today`) : tr ? 'Çalışıyorum' : 'Working'}</T></View>
      </View>
      <T f="round" size={14} color="#B4AEE6" style={{ marginTop: 6, marginHorizontal: 24 }}>{hello}</T>

      <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Beemy’nin mesajlarını aç' : 'Open Beemy’s messages'} onPress={open} style={st.bubble} testID="stage-bubble">
        <T f="displayBold" size={23} lh={1.15}>{line.title}</T>
        {line.sub ? <T size={16} color={SUB} style={{ marginTop: 6 }}>{line.sub}</T> : null}
        <View style={st.tail} />
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Beemy ile konuş' : 'Talk to Beemy'} onPress={open} style={{ alignItems: 'center', marginTop: 4 }}>
        <TalkingBeemy mood="home" width={mascot} />
      </Pressable>

      <View style={st.chips}>
        {ITEMS.map((i) => {
          const s = itemStatus(i);
          if (s === 'skipped' || s === 'undone') return null;
          return (
            <Pressable key={i.id} accessibilityRole="button" onPress={open} style={[st.chip, s === 'asks' && st.chipAsk]} testID={`stage-chip-${i.id}`}>
              <T f="round" size={13} color={s === 'asks' ? NIGHT : '#EEEBFF'}>{s === 'asks' ? (tr ? `${i.chip.tr}?` : `${i.chip.en}?`) : tr ? i.chip.tr : i.chip.en}</T>
            </Pressable>
          );
        })}
      </View>

      <View style={st.sheet}>
        <View style={st.row}>
          <Pressable accessibilityRole="button" onPress={primary.go} style={st.primary} testID="stage-primary">
            <T f="display" size={19} color={C.white} lh={1.2}>{primary.label}</T>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Sesli konuş' : 'Speak'} onPress={() => router.push('/voice' as Href)} style={st.mic}>
            <Ionicons name="mic" size={24} color={C.white} />
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" onPress={secondary.go} style={st.secondary} testID={secondary.id}>
          <T f="roundHeavy" size={16} color={NIGHT} lh={1.2}>{secondary.label}</T>
        </Pressable>
        {footer}
      </View>
    </View>
  );
}

type Msg = { from: 'beemy' | 'me'; text: string };

/** v3 · Beemy's messages: what it did, the holiday, and quick answers. Opens from the stage. */
export function MessagesScreen() {
  const { language } = useApp();
  const tr = language === 'tr';
  const toast = useToast();
  const agent = useAgent();
  useBrief();
  const insets = useSafeAreaInsets();
  const hello = useHello(tr);
  const [chat, setChat] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const h = hotelById(agent.bookedId) ?? hotelById(agent.pickId) ?? ranking().pick;
  const until = cancelDay(h, tr ? 'tr' : 'en');
  const done = doneItems().length;
  const asks = askingItems().length;

  const reply = (me: string, beemy: string, speak = false) => {
    setChat((c) => [...c, { from: 'me', text: me }, { from: 'beemy', text: beemy }]);
    if (speak) void say(beemy, tr);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  };
  const quick: Array<{ label: string; go: () => void; id: string }> = [];
  if (agent.phase === 'booked' && agent.auto) {
    quick.push({ id: 'thanks', label: tr ? 'Süper, teşekkürler' : 'Great, thanks', go: () => reply(tr ? 'Süper, teşekkürler' : 'Great, thanks', tr ? 'Rica ederim! Yola çıkmadan bir gün önce sana hatırlatırım.' : "You're welcome! I'll remind you the day before you leave.") });
  }
  if (agent.phase !== 'working') quick.push({ id: 'why', label: tr ? 'Neden bu otel?' : 'Why this hotel?', go: () => reply(tr ? 'Neden bu otel?' : 'Why this hotel?', whyLine(agent, tr), true) });
  if (agent.phase === 'booked' && agent.auto) {
    quick.push({ id: 'undo', label: tr ? 'Geri al' : 'Undo', go: () => void cancelBooking().then((ok) => ok && reply(tr ? 'Geri al' : 'Undo', tr ? 'Tamam, ücretsiz iptal ettim ve takviminden çıkardım. Karar sende; seçenekleri hazır tuttum.' : "OK, I cancelled at no cost and took it off your calendar. Your call now; the options are ready.")) });
  }
  if (agent.phase === 'ready') quick.push({ id: 'decide', label: tr ? 'Kararı gör' : 'See the choice', go: () => router.push('/plan/decide' as Href) });
  quick.push({ id: 'limits', label: tr ? 'Yetkilerim' : 'My limits', go: () => router.push('/plan/rules' as Href) });

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    reply(text, tr ? 'Not aldım. Buna bakıp sana dönerim; para ya da imza gerekirse önce sorarım.' : "Noted. I'll look into it and come back to you; if it needs money or a signature, I'll ask first.");
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#F6F5FB' }} testID="messages">
      <View style={[st.head, { paddingTop: insets.top + 10 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Geri' : 'Back'} hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.replace('/home' as Href))} style={st.back}>
          <Ionicons name="chevron-back" size={22} color={C.white} />
        </Pressable>
        <T f="display" size={30} color={C.white} lh={1.05} style={{ marginTop: 10 }}>Beemy</T>
        <T f="round" size={14} color="#B4AEE6">{tr ? 'sana yazdı · şimdi' : 'wrote to you · now'}</T>
        <View style={st.peek} pointerEvents="none"><TalkingBeemy mood="home" width={210} /></View>
      </View>

      <ScrollView ref={scroll} contentContainerStyle={st.thread}>
        <View style={[st.msg, { borderTopLeftRadius: 6 }]}><T size={16}>{done ? (tr ? `${hello}. Sen yokken ${done} küçük işi hallettim.` : `${hello}. While you were away I took care of ${done} small things.`) : `${hello}.`}</T></View>

        <View style={[st.msg, { paddingVertical: 4, width: '86%' }]}>
          {ITEMS.map((i, n) => {
            const s = itemStatus(i);
            if (s === 'skipped') return null;
            return (
              <View key={i.id} style={[st.item, n > 0 && { borderTopWidth: 1, borderTopColor: '#EEEBFF' }]} testID={`msg-${i.id}-${s}`}>
                <Ionicons name={s === 'done' ? 'checkmark' : s === 'undone' ? 'arrow-undo-outline' : 'help'} size={18} color={s === 'done' ? '#067647' : s === 'undone' ? C.muted : C.amber} />
                <T f={s === 'asks' ? 'round' : 'roundText'} size={15} color={s === 'undone' ? C.muted : INK} style={{ flex: 1 }}>{s === 'asks' ? (tr ? i.ask.tr : i.ask.en) : s === 'undone' ? (tr ? 'Geri aldım.' : 'Undone.') : tr ? i.done.tr : i.done.en}</T>
                {s === 'done' ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Geri al' : 'Undo'} hitSlop={8} onPress={() => { undoItem(i.id); toast(tr ? 'Geri aldım.' : 'Undone.'); }} testID={`msg-undo-${i.id}`}>
                    <T f="roundHeavy" size={13} color="#4B3FD6">{tr ? 'Geri al' : 'Undo'}</T>
                  </Pressable>
                ) : s === 'asks' ? (
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Pressable accessibilityRole="button" hitSlop={8} onPress={() => approveItem(i.id)} testID={`msg-yes-${i.id}`}><T f="roundHeavy" size={13} color="#4B3FD6">{tr ? 'Yap' : 'Do it'}</T></Pressable>
                    <Pressable accessibilityRole="button" hitSlop={8} onPress={() => skipItem(i.id)}><T f="roundHeavy" size={13} color={C.muted}>{tr ? 'Geç' : 'Skip'}</T></Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>

        <Pressable accessibilityRole="button" onPress={() => router.push((agent.phase === 'working' ? '/plan' : '/plan/decide') as Href)} style={[st.msg, st.trip]} testID="msg-trip">
          <T f="roundHeavy" size={13} color="#8A6200">
            {agent.phase === 'working' ? (tr ? 'Şu an üzerinde çalışıyorum' : "I'm on it now") : agent.phase === 'booked' && agent.auto ? (tr ? 'Sınırlarının içindeydi, ayırdım' : 'Inside your limits, so I booked it') : agent.phase === 'booked' ? (tr ? 'Rezerve edildi' : 'Booked') : tr ? 'Senin kararın' : 'Your call'}
          </T>
          <T f="display" size={21} lh={1.1}>{agent.phase === 'working' ? (tr ? 'Haziran tatilin' : 'Your June holiday') : `${h.name}, ${tr ? h.place.tr : h.place.en}`}</T>
          <T f="round" size={15} color={SUB}>{agent.phase === 'working' ? (tr ? (agent.current?.tr ?? '') : (agent.current?.en ?? '')) : `${tr ? LEAVE.text.tr : LEAVE.text.en} · ${formatMoney(priceNow(h))}${h.seaView ? (tr ? ' · deniz manzaralı' : ' · sea view') : ''}`}</T>
        </Pressable>

        {agent.phase === 'booked' && agent.auto && until ? <View style={[st.msg, { borderBottomLeftRadius: 6 }]}><T size={16}>{tr ? `Beğenmezsen ${until} tarihine kadar ücretsiz geri alırım.` : `If you don't like it, I can undo it for free until ${until}.`}</T></View> : null}
        {asks ? <View style={st.msg}><T size={16}>{tr ? 'Bir de yukarıdakine senin cevabın lazım.' : 'And I need your answer on the one above.'}</T></View> : null}

        {chat.map((m, i) => (
          <View key={i} style={m.from === 'me' ? st.mine : st.msg} testID={m.from === 'me' ? 'msg-me' : 'msg-beemy'}>
            <T size={16} color={m.from === 'me' ? C.white : INK}>{m.text}</T>
          </View>
        ))}

        <View style={st.quick}>
          {quick.map((q, i) => (
            <Pressable key={q.id} accessibilityRole="button" onPress={q.go} style={i === 0 ? st.qMain : st.q} testID={`quick-${q.id}`}>
              <T f="roundHeavy" size={15} color={i === 0 ? C.white : NIGHT} lh={1.2}>{q.label}</T>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <View style={[st.compose, { paddingBottom: insets.bottom + 14 }]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={send}
          returnKeyType="send"
          placeholder={tr ? 'Beemy’ye yaz ya da konuş' : 'Write or talk to Beemy'}
          placeholderTextColor={C.muted}
          accessibilityLabel={tr ? 'Beemy’ye yaz' : 'Write to Beemy'}
          style={st.input}
          testID="msg-input"
        />
        <Pressable accessibilityRole="button" accessibilityLabel={draft.trim() ? (tr ? 'Gönder' : 'Send') : tr ? 'Sesli konuş' : 'Speak'} onPress={() => (draft.trim() ? send() : router.push('/voice' as Href))} style={st.mic}>
          <Ionicons name={draft.trim() ? 'arrow-up' : 'mic'} size={22} color={C.white} />
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  stage: { flex: 1, backgroundColor: NIGHT },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24 },
  pill: { backgroundColor: '#ffffff1f', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  bubble: { marginTop: 18, marginHorizontal: 24, alignSelf: 'flex-start', maxWidth: 320, backgroundColor: C.white, borderRadius: 26, paddingHorizontal: 20, paddingVertical: 16 },
  tail: { position: 'absolute', left: 54, bottom: -10, width: 24, height: 24, backgroundColor: C.white, borderRadius: 4, transform: [{ rotate: '45deg' }] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, paddingHorizontal: 16, marginTop: 2 },
  chip: { backgroundColor: '#ffffff1a', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipAsk: { backgroundColor: '#FFF1DB' },
  sheet: { marginTop: 'auto', backgroundColor: '#EEEBFF', borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16, gap: 12 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  primary: { flex: 1, height: 56, borderRadius: 28, backgroundColor: NIGHT, alignItems: 'center', justifyContent: 'center' },
  mic: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#7C5CFA', alignItems: 'center', justifyContent: 'center' },
  secondary: { height: 48, borderRadius: 24, borderWidth: 2, borderColor: '#2A247033', alignItems: 'center', justifyContent: 'center' },
  head: { backgroundColor: NIGHT, paddingHorizontal: 24, paddingBottom: 26, borderBottomLeftRadius: 44, minHeight: 170, overflow: 'hidden' },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#ffffff1f', alignItems: 'center', justifyContent: 'center' },
  peek: { position: 'absolute', right: -40, bottom: -24 },
  thread: { padding: 18, gap: 10 },
  msg: { alignSelf: 'flex-start', maxWidth: '86%', backgroundColor: C.white, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12 },
  mine: { alignSelf: 'flex-end', maxWidth: '80%', backgroundColor: NIGHT, borderRadius: 22, borderBottomRightRadius: 6, paddingHorizontal: 16, paddingVertical: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  trip: { backgroundColor: '#FFF1DB', gap: 4, width: '86%' },
  quick: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 6 },
  qMain: { backgroundColor: NIGHT, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 11 },
  q: { backgroundColor: C.white, borderWidth: 2, borderColor: '#2A247033', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9 },
  compose: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingHorizontal: 16, paddingTop: 10, backgroundColor: '#F6F5FB' },
  input: { flex: 1, height: 52, borderRadius: 26, backgroundColor: C.white, borderWidth: 2, borderColor: '#EEEBFF', paddingHorizontal: 18, fontFamily: fonts.roundText, fontSize: 16, color: INK },
});
