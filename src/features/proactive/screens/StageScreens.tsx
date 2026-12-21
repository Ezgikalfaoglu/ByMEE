import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/components';
import { useApp } from '@/features/start-profile/app-context';
import { C } from '@/features/start-profile/components/ScreenParts';
import { firstName, greeting, useProfile } from '@/features/start-profile/lib/greeting';
import { fonts } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';
import { TalkingBeemy } from '../components/TalkingBeemy';
import { addTask, approveItem, askingItems, doneItems, ITEMS, itemStatus, skipItem, undoItem, useBrief } from '../data/brief';
import { bookHoliday, BUDGET, cancelBooking, cancelDay, hotelById, LEAVE, priceNow, ranking, VACATION_TASK_ID, type AgentState } from '../data/vacation';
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

/** The headline on Home: what Beemy wants you to know, in a few words. */
export function homeHeadline(agent: AgentState, tr: boolean): string {
  if (agent.phase === 'working') return tr ? 'Tatilin için çalışıyorum.' : "I'm on your holiday.";
  if (agent.phase === 'waiting_payment') return tr ? 'Onayını bekliyorum.' : 'Waiting for your OK.';
  if (agent.phase === 'booked' && agent.auto) return tr ? 'Otelini ayırdım.' : 'I booked your hotel.';
  if (agent.phase === 'booked') return tr ? 'Tatilin hazır.' : 'Your holiday is set.';
  return tr ? 'Bir kararın var.' : 'One decision for you.';
}

const LAV = '#EEEBFF';
const VIOLET = '#7C5CFA';

/** A chunky, pressable "toy" button (the companion style the team picked on 21 Dec). */
function Toy({ label, onPress, kind = 'main', id }: { label: string; onPress: () => void; kind?: 'main' | 'soft'; id?: string }) {
  const main = kind === 'main';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={id}
      style={({ pressed }) => [st.toy, main ? st.toyMain : st.toySoft, pressed && { borderBottomWidth: 2, transform: [{ translateY: 3 }] }]}
    >
      <T f="display" size={18} color={main ? C.white : VIOLET} lh={1.2}>{label}</T>
    </Pressable>
  );
}

/**
 * 09 · Home, v4 (21 Dec, the "companion" style the team picked from the Figma AI tries): one calm
 * colour, Beemy in the middle, one headline, one card with the one thing that needs you, chunky
 * buttons. Tap Beemy and it tells you the rest. "4 done" opens what it did. No chat: the box at the
 * bottom hands Beemy a new job.
 */
export function StageHome({ footer }: { footer?: React.ReactNode }) {
  const { language } = useApp();
  const tr = language === 'tr';
  const toast = useToast();
  const agent = useAgent();
  const brief = useBrief();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const hello = useHello(tr);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const spoken = useRef<string | null>(null);
  useEffect(() => {
    if ((agent.phase === 'ready' || agent.phase === 'booked') && spoken.current !== agent.phase) {
      spoken.current = agent.phase;
      void say(briefLine(agent, tr, hello), tr);
    }
  }, [agent, tr, hello]);

  const h = hotelById(agent.bookedId) ?? hotelById(agent.pickId) ?? ranking().pick;
  const done = doneItems().length + (agent.phase === 'booked' ? 1 : 0);
  const mascot = Math.max(180, Math.min(width * 0.62, height * 0.29, 270));
  const until = cancelDay(h, tr ? 'tr' : 'en');
  const short = `${h.name.split(' ').slice(0, 2).join(' ')}, ${tr ? h.place.tr : h.place.en}`;
  const photoUri = h.photos.find((p) => p.uri)?.uri;

  const book = async () => {
    setBusy(true);
    try {
      const out = await bookHoliday(h.id);
      if (out.kind === 'approve') router.push(`/task/${VACATION_TASK_ID}/approve-payment?actionId=${encodeURIComponent(out.actionId)}` as Href);
      else if (out.kind === 'blocked') toast(out.reason ?? (tr ? 'Engellendi' : 'Blocked'));
    } finally {
      setBusy(false);
    }
  };
  const give = () => {
    const t = draft.trim();
    if (!t) return;
    addTask(t);
    setDraft('');
    void say(tr ? 'Tamam, buna bakıyorum.' : "OK, I'm on it.", tr);
    toast(tr ? 'Tamam, buna bakıyorum.' : "OK, I'm on it.");
  };
  const lastTask = brief.tasks[brief.tasks.length - 1];

  return (
    <View style={[st.home, { paddingTop: insets.top + 26 }]} testID="stage">
      <T f="display" size={34} color={NIGHT} lh={1.1} style={{ textAlign: 'center', paddingHorizontal: 24 }}>{homeHeadline(agent, tr)}</T>

      <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Beemy’yi dinle' : 'Listen to Beemy'} onPress={() => void say(briefLine(agent, tr, hello), tr)} style={{ alignItems: 'center', marginTop: 8 }} testID="stage-beemy">
        <View style={[st.ring, { width: mascot, height: mascot, borderRadius: mascot / 2 }]}>
          <TalkingBeemy mood="home" width={mascot * 0.84} style={{ marginTop: mascot * 0.06 }} />
        </View>
      </Pressable>

      <View style={st.card} testID={`home-card-${agent.phase}`}>
        <Pressable accessibilityRole="button" onPress={() => router.push('/done' as Href)} style={st.badge} testID="home-done">
          <T f="roundHeavy" size={13} color={C.white} lh={1.2}>{tr ? `${done} iş bitti` : `${done} done`}</T>
        </Pressable>
        {agent.phase === 'working' ? (
          <>
            <View style={st.cardRow}>
              <View style={st.thumb}><Ionicons name="airplane" size={30} color={C.white} /></View>
              <View style={{ flex: 1, gap: 4 }}>
                <T f="display" size={21} lh={1.1}>{tr ? 'Haziran tatili' : 'June holiday'}</T>
                <T f="round" size={14} color={SUB}>{tr ? (agent.current?.tr ?? '') : (agent.current?.en ?? '')}</T>
                <View style={st.bar}><View style={[st.barFill, { width: `${Math.round((agent.steps.length / 8) * 100)}%` }]} /></View>
              </View>
            </View>
            <View style={st.toys}><Toy kind="soft" label={tr ? 'Ne yaptığımı gör' : 'See what I’m doing'} onPress={() => router.push('/plan' as Href)} id="home-see" /></View>
          </>
        ) : (
          <>
            <View style={st.cardRow}>
              <View style={st.thumb}>{photoUri ? <Image source={{ uri: photoUri }} style={st.thumbImg} accessibilityIgnoresInvertColors /> : <Ionicons name="image" size={30} color={C.white} />}</View>
              <View style={{ flex: 1, gap: 6 }}>
                <T f="display" size={21} lh={1.1}>{short}</T>
                <View style={st.meta}><Ionicons name="calendar-outline" size={17} color={VIOLET} /><T f="round" size={15} color={SUB}>{tr ? '14–18 Haziran' : '14–18 June'}</T></View>
                <View style={st.meta}><View style={st.lira}><T f="roundHeavy" size={11} color={C.white} lh={1}>₺</T></View><T f="round" size={15} color={SUB}>{formatMoney(priceNow(h))}</T></View>
              </View>
            </View>
            {agent.phase === 'booked' && agent.auto && until ? <T f="round" size={13} color={SUB}>{tr ? `${until} tarihine kadar ücretsiz geri alabilirsin.` : `Free to undo until ${until}.`}</T> : null}
            <View style={st.toys}>
              {agent.phase === 'ready' ? (
                <>
                  <Toy label={busy ? (tr ? 'Bir saniye…' : 'One moment…') : tr ? 'Onayla' : 'Approve'} onPress={() => void book()} id="home-approve" />
                  <Toy kind="soft" label={tr ? 'Başka' : 'Other'} onPress={() => router.push('/plan/decide' as Href)} id="home-other" />
                </>
              ) : agent.phase === 'waiting_payment' ? (
                <Toy label={tr ? 'Onayı aç' : 'Open the OK'} onPress={() => agent.actionId && router.push(`/task/${VACATION_TASK_ID}/approve-payment?actionId=${encodeURIComponent(agent.actionId)}` as Href)} id="home-open" />
              ) : agent.auto ? (
                <>
                  <Toy label={tr ? 'Harika' : 'Great'} onPress={() => toast(tr ? 'Süper! İyi tatiller dilerim.' : 'Lovely! Have a great holiday.')} id="home-great" />
                  <Toy kind="soft" label={tr ? 'Geri al' : 'Undo'} onPress={() => void cancelBooking().then((ok) => ok && toast(tr ? 'Ücretsiz iptal ettim. Karar sende.' : 'Cancelled at no cost. Your call now.'))} id="stage-undo" />
                </>
              ) : (
                <Toy kind="soft" label={tr ? 'Gör' : 'See it'} onPress={() => router.push('/plan/decide' as Href)} id="home-see-booked" />
              )}
            </View>
          </>
        )}
      </View>

      <View style={{ marginTop: 'auto', paddingHorizontal: 20, paddingBottom: 14, gap: 10 }}>
        {lastTask ? <T f="round" size={14} color={SUB} style={{ textAlign: 'center' }}>{tr ? `Üzerinde çalışıyorum: ${lastTask}` : `On it: ${lastTask}`}</T> : null}
        <View style={st.give}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={give}
            returnKeyType="send"
            placeholder={tr ? 'Beemy’ye bir iş ver' : 'Give Beemy a job'}
            placeholderTextColor="#9C95CF"
            accessibilityLabel={tr ? 'Beemy’ye bir iş ver' : 'Give Beemy a job'}
            style={st.giveInput}
            testID="home-give"
          />
          <Pressable accessibilityRole="button" accessibilityLabel={draft.trim() ? (tr ? 'Gönder' : 'Send') : tr ? 'Sesli söyle' : 'Say it'} onPress={() => (draft.trim() ? give() : router.push('/voice' as Href))} style={st.giveMic}>
            <Ionicons name={draft.trim() ? 'arrow-up' : 'mic'} size={22} color={C.white} />
          </Pressable>
        </View>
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
  home: { flex: 1, backgroundColor: C.white },
  ring: { backgroundColor: LAV, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  card: { marginHorizontal: 20, marginTop: 22, backgroundColor: C.white, borderRadius: 26, padding: 18, paddingTop: 20, gap: 14, borderWidth: 2, borderColor: '#E6E1FF', borderBottomWidth: 6, borderBottomColor: '#D7CEFF' },
  badge: { position: 'absolute', top: -14, right: 18, backgroundColor: VIOLET, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, zIndex: 2 },
  cardRow: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  thumb: { width: 84, height: 84, borderRadius: 20, backgroundColor: VIOLET, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thumbImg: { width: 84, height: 84 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lira: { width: 18, height: 18, borderRadius: 9, backgroundColor: VIOLET, alignItems: 'center', justifyContent: 'center' },
  bar: { height: 8, borderRadius: 4, backgroundColor: LAV, overflow: 'hidden', marginTop: 4 },
  barFill: { height: 8, borderRadius: 4, backgroundColor: VIOLET },
  toys: { flexDirection: 'row', gap: 10 },
  toy: { flex: 1, height: 54, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 5 },
  toyMain: { backgroundColor: NIGHT, borderBottomColor: '#17134A' },
  toySoft: { backgroundColor: C.white, borderWidth: 2, borderColor: VIOLET, borderBottomColor: VIOLET },
  give: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: LAV, borderRadius: 30, paddingLeft: 20, paddingRight: 6, height: 60 },
  giveInput: { flex: 1, fontFamily: fonts.round, fontSize: 16, color: INK },
  giveMic: { width: 48, height: 48, borderRadius: 24, backgroundColor: VIOLET, alignItems: 'center', justifyContent: 'center' },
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

/** "4 done" on Home: what Beemy did on its own, each with Undo, and your limits. Same calm colour. */
export function DoneScreen() {
  const { language } = useApp();
  const tr = language === 'tr';
  const toast = useToast();
  const agent = useAgent();
  useBrief();
  const insets = useSafeAreaInsets();
  const h = hotelById(agent.bookedId);
  const rows = ITEMS.filter((i) => itemStatus(i) !== 'skipped');
  return (
    <View style={[st.home, { paddingTop: insets.top + 12, paddingHorizontal: 20 }]} testID="done">
      <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Geri' : 'Back'} hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.replace('/home' as Href))} style={[st.back, { backgroundColor: C.white }]}>
        <Ionicons name="chevron-back" size={22} color={NIGHT} />
      </Pressable>
      <T f="display" size={32} color={NIGHT} lh={1.1} style={{ marginTop: 14 }}>{tr ? 'Yaptıklarım' : 'What I did'}</T>
      <View style={[st.card, { marginHorizontal: 0, marginTop: 16, gap: 0, paddingVertical: 6 }]}>
        {agent.phase === 'booked' && h ? (
          <View style={st.item}>
            <Ionicons name="airplane" size={18} color={VIOLET} />
            <T f="round" size={15} style={{ flex: 1 }}>{tr ? `${h.name} ayrıldı` : `${h.name} booked`}</T>
          </View>
        ) : null}
        {rows.map((i) => {
          const s = itemStatus(i);
          return (
            <View key={i.id} style={[st.item, { borderTopWidth: 1, borderTopColor: LAV }]} testID={`done-${i.id}-${s}`}>
              <Ionicons name={s === 'done' ? 'checkmark' : s === 'undone' ? 'arrow-undo-outline' : 'help'} size={18} color={s === 'done' ? '#067647' : s === 'undone' ? C.muted : C.amber} />
              <T f="round" size={15} color={s === 'undone' ? C.muted : INK} style={{ flex: 1 }}>{s === 'asks' ? (tr ? i.ask.tr : i.ask.en) : s === 'undone' ? (tr ? 'Geri aldım.' : 'Undone.') : tr ? i.done.tr : i.done.en}</T>
              {s === 'done' ? (
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { undoItem(i.id); toast(tr ? 'Geri aldım.' : 'Undone.'); }} testID={`done-undo-${i.id}`}>
                  <T f="roundHeavy" size={13} color={VIOLET}>{tr ? 'Geri al' : 'Undo'}</T>
                </Pressable>
              ) : s === 'asks' ? (
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => approveItem(i.id)}><T f="roundHeavy" size={13} color={VIOLET}>{tr ? 'Yap' : 'Do it'}</T></Pressable>
              ) : null}
            </View>
          );
        })}
      </View>
      <View style={[st.toys, { marginTop: 18 }]}>
        <Toy kind="soft" label={tr ? 'Yetkilerim' : 'My limits'} onPress={() => router.push('/plan/rules' as Href)} id="done-limits" />
      </View>
    </View>
  );
}
