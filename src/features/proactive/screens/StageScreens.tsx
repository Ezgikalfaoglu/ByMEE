import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/components';
import { useApp } from '@/features/start-profile/app-context';
import { C } from '@/features/start-profile/components/ScreenParts';
import { firstName, greeting, useProfile } from '@/features/start-profile/lib/greeting';
import { fonts } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';
import { Btn, Check, GiveBar, SIDE, SideStage, T as ST } from '../components/SideStage';
import { SwipeDeck, type DeckCard } from '../components/SwipeDeck';
import { WorkStrips, type Strip } from '../components/WorkStrips';
import { TalkingBeemy } from '../components/TalkingBeemy';
import { addTask, approveItem, askingItems, doneItems, ITEMS, itemStatus, minutesSaved, skipItem, undoItem, useBrief } from '../data/brief';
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

/** Each job has its own colour (21 Dec: "add a few colours"; no yellow). Behind Beemy it shows as a soft tint. */
export const JOB_COLORS = {
  holiday: { main: '#2E7FC0', tint: '#D6E9F8' },
  meeting: { main: '#D2553A', tint: '#F9DDD3' },
  subscription: { main: '#17834D', tint: '#D3EFDF' },
  delivery: { main: '#A2449F', tint: '#EFD9EF' },
} as const;
type JobId = keyof typeof JOB_COLORS;
const JOB_NAMES: Record<JobId, { tr: string; en: string }> = {
  holiday: { tr: 'Tatil', en: 'Holiday' },
  meeting: { tr: 'Toplantı', en: 'Meeting' },
  subscription: { tr: 'Abonelik', en: 'Plan' },
  delivery: { tr: 'Kargo', en: 'Parcel' },
};

let greeted = false;
let deckSeen = false;

/**
 * 09 · Home, v5 (21 Dec, Ezgi's sketch, approved): Beemy big on the left, cut off by the screen edge,
 * saying one sentence. On the right Beemy's jobs, one per page, each in its own colour: swipe left
 * for the next one or tap its name. Touch Beemy to hear it, hold it (or pull the handle all the way
 * right) to talk. The box at the bottom hands Beemy a new job (not a chat).
 */
export function StageHome({ footer, deck = false }: { footer?: React.ReactNode; deck?: boolean }) {
  const { language } = useApp();
  const tr = language === 'tr';
  const toast = useToast();
  const agent = useAgent();
  const brief = useBrief();
  const hello = useHello(tr);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const [pageW, setPageW] = useState(0);
  const pager = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [deckOpen, setDeckOpen] = useState(() => deck && !deckSeen);
  const [taskStrips, setTaskStrips] = useState<Strip[]>([]);
  const [taskShow, setTaskShow] = useState(false);
  const stripTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (stripTimer.current) clearTimeout(stripTimer.current); }, []);
  const spoken = useRef<string | null>(null);
  useEffect(() => {
    if ((agent.phase === 'ready' || agent.phase === 'booked') && spoken.current !== agent.phase) {
      spoken.current = agent.phase;
      void say(briefLine(agent, tr, hello), tr);
    } else if (!greeted && agent.phase === 'working') {
      // Good morning on opening: one sentence, the way a person would say it.
      greeted = true;
      const n = doneItems().length;
      void say(n ? (tr ? `${hello}. Gece ${n} iş hallettim, şimdi tatilin için çalışıyorum.` : `${hello}. I did ${n} things overnight; now I'm on your holiday.`) : `${hello}.`, tr);
    }
  }, [agent, tr, hello]);

  const h = hotelById(agent.bookedId) ?? hotelById(agent.pickId) ?? ranking().pick;
  const items = ITEMS.filter((i) => itemStatus(i) !== 'skipped');
  const done = doneItems().length + (agent.phase === 'booked' ? 1 : 0);
  const until = cancelDay(h, tr ? 'tr' : 'en');
  const short = `${h.name.split(' ').slice(0, 2).join(' ')}, ${tr ? h.place.tr : h.place.en}`;
  const jobs: JobId[] = ['holiday', ...(items.map((i) => i.id) as JobId[])];
  const job = jobs[Math.min(page, jobs.length - 1)];
  const item = items.find((i) => i.id === job);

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
  const give = (t: string) => {
    addTask(t);
    void say(tr ? 'Tamam, buna bakıyorum.' : "OK, I'm on it.", tr);
    toast(tr ? 'Tamam, buna bakıyorum.' : "OK, I'm on it.");
    // The helpers split the new job and slide in, then slide out again.
    setTaskStrips([
      { id: 'look', text: tr ? `Araştırıyorum: ${t}` : `Looking into: ${t}`, color: 'blue' },
      { id: 'compare', text: tr ? 'Seçenekleri karşılaştırıyorum' : 'Comparing the options', color: 'green' },
      { id: 'back', text: tr ? 'Sana tek kararla döneceğim' : "I'll come back with one choice", color: 'pink' },
    ]);
    setTaskShow(true);
    if (stripTimer.current) clearTimeout(stripTimer.current);
    stripTimer.current = setTimeout(() => setTaskShow(false), 7000);
  };
  // While Beemy works on the holiday, three helpers each do one part of it.
  const holidayStrips: Strip[] = agent.phase === 'working'
    ? [
        { id: 'hotels', text: tr ? 'Otelleri arıyorum' : 'Looking for hotels', color: 'blue' },
        { id: 'mail', text: tr ? 'Otele e-posta yazıyorum' : 'Writing to the hotel', color: 'coral' },
        { id: 'sites', text: tr ? 'Siteleri geziyorum' : 'Checking the sites', color: 'green' },
      ]
    : [];
  const strips = taskShow ? taskStrips : holidayStrips;

  // What waits for you, as cards to swipe when the app opens.
  const cards: DeckCard[] = [];
  if (agent.phase === 'ready') cards.push({ id: 'holiday', tag: tr ? 'Tatil' : 'Holiday', color: 'blue', text: tr ? `${h.name} senin için uygun. ${formatMoney(priceNow(h))}.` : `${h.name} fits you. ${formatMoney(priceNow(h))}.`, yes: { label: tr ? 'Onayla' : 'Approve', run: () => void book() }, no: { label: tr ? 'Sonra' : 'Later', run: () => undefined } });
  if (agent.phase === 'booked' && agent.auto) cards.push({ id: 'holiday', tag: tr ? 'Tatil' : 'Holiday', color: 'blue', text: tr ? `${h.name} otelini senin için ayırdım.` : `I booked ${h.name} for you.`, yes: { label: tr ? 'Harika' : 'Great', run: () => undefined }, no: { label: tr ? 'Geri al' : 'Undo', run: () => void cancelBooking() } });
  for (const i of ITEMS) {
    const s0 = itemStatus(i);
    const color = ({ meeting: 'coral', subscription: 'green', delivery: 'pink' } as const)[i.id as 'meeting'] ?? 'coral';
    const tag = tr ? JOB_NAMES[i.id as JobId]?.tr ?? '' : JOB_NAMES[i.id as JobId]?.en ?? '';
    if (s0 === 'asks') cards.push({ id: i.id, tag, color, text: tr ? i.ask.tr : i.ask.en, yes: { label: tr ? 'Yap' : 'Do it', run: () => approveItem(i.id) }, no: { label: tr ? 'Geç' : 'Skip', run: () => skipItem(i.id) } });
    else if (s0 === 'done') cards.push({ id: i.id, tag, color, text: tr ? i.done.tr : i.done.en, yes: { label: tr ? 'Tamam' : 'OK', run: () => undefined }, no: { label: tr ? 'Geri al' : 'Undo', run: () => undoItem(i.id) } });
  }
  // The stack is fixed when it opens, so answering a card doesn't reshuffle the ones after it.
  const deckCards = useRef<DeckCard[] | null>(null);
  if (deckOpen && !deckCards.current && cards.length) deckCards.current = cards;
  const closeDeck = () => {
    deckSeen = true;
    setDeckOpen(false);
  };
  const goTo = (n: number) => {
    setPage(n);
    pager.current?.scrollTo({ x: n * pageW, animated: true });
  };
  const lastTask = brief.tasks[brief.tasks.length - 1];
  const line = job === 'holiday' || !item ? homeHeadline(agent, tr) : itemStatus(item) === 'asks' ? (tr ? 'Buna senin cevabın lazım.' : 'I need your answer on this.') : itemStatus(item) === 'undone' ? (tr ? 'Bunu geri aldım.' : 'I undid this.') : tr ? 'Bunu da hallettim.' : 'I did this too.';

  return (
    <View style={{ flex: 1 }}>
    <SideStage
      testID="stage"
      drag
      tint={page === 0 ? SIDE.bg : JOB_COLORS[job].tint}
      pose={page === 0 && agent.phase === 'working' ? 'research' : 'home'}
      label="Beemy"
      line={line}
      onBeemy={() => void say(job === 'holiday' || !item ? briefLine(agent, tr, hello) : tr ? item.said.tr : item.said.en, tr)}
      onLongBeemy={() => router.push('/voice' as Href)}
      onSlideFull={() => router.push('/voice' as Href)}
      bottom={
        <>
          <WorkStrips strips={strips} show={taskShow || agent.phase === 'working'} />
          <GiveBar placeholder={tr ? 'Beemy’ye bir iş ver…' : 'Give Beemy a job…'} onGive={give} testID="home-give" />
        </>
      }
    >
      <Pressable accessibilityRole="button" onPress={() => router.push('/done' as Href)} style={st.doneHead} testID="home-done">
        <ST f="bold" size={13} color={SIDE.sub}>{tr ? 'Bugün yaptıklarım' : 'Done today'}</ST>
        <View style={st.count}><ST f="bold" size={12} color={SIDE.night} lh={1.2}>{tr ? `${done} iş bitti` : `${done} done`}</ST></View>
      </Pressable>
      <View style={st.tabs} accessibilityRole="tablist">
        {jobs.map((j, n) => (
          <Pressable key={j} accessibilityRole="tab" accessibilityState={{ selected: n === page }} onPress={() => goTo(n)} style={[st.tab, { borderColor: JOB_COLORS[j].main }, n === page && { backgroundColor: JOB_COLORS[j].main }]} testID={`home-tab-${j}`}>
            <ST f="bold" size={12} lh={1.2} color={n === page ? C.white : JOB_COLORS[j].main}>{tr ? JOB_NAMES[j].tr : JOB_NAMES[j].en}</ST>
          </Pressable>
        ))}
      </View>

      <View style={{ flex: 1 }} onLayout={(e) => setPageW(e.nativeEvent.layout.width)}>
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => pageW && setPage(Math.round(e.nativeEvent.contentOffset.x / pageW))}
          onScroll={(e) => { if (pageW) { const n = Math.round(e.nativeEvent.contentOffset.x / pageW); if (n !== page) setPage(n); } }}
          scrollEventThrottle={32}
          testID="home-pager"
        >
          <ScrollView style={{ width: pageW || undefined }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 12, paddingRight: 2 }}>
            <View style={[st.turn, { backgroundColor: agent.phase === 'working' ? JOB_COLORS.holiday.main : SIDE.night }]} testID={`home-card-${agent.phase}`}>
              <ST f="bold" size={12} color="#FFFFFFCC">{agent.phase === 'working' ? (tr ? 'Şu an' : 'Right now') : agent.phase === 'booked' ? (tr ? 'Tatilin' : 'Your holiday') : tr ? 'Senin sıran' : 'Your turn'}</ST>
              {agent.phase === 'working' ? (
                <>
                  <ST f="bold" size={17} color={C.white}>{tr ? 'Haziran tatili' : 'June holiday'}</ST>
                  <ST f="medium" size={13} color="#FFFFFFD9">{tr ? (agent.current?.tr ?? '') : (agent.current?.en ?? '')}</ST>
                  <View style={st.bar}><View style={[st.barFill, { width: `${Math.round((agent.steps.length / 8) * 100)}%` }]} /></View>
                  <Btn kind="white" label={tr ? 'Ne yaptığımı gör' : 'See what I’m doing'} onPress={() => router.push('/plan' as Href)} id="home-see" />
                </>
              ) : (
                <>
                  <ST f="bold" size={17} color={C.white}>{short}</ST>
                  <ST f="medium" size={13} color="#C9C3F5">{`${tr ? '14–18 Haz' : '14–18 Jun'} · ${formatMoney(priceNow(h))}`}</ST>
                  {agent.phase === 'booked' && agent.auto && until ? <ST f="medium" size={13} color="#E4DEFF">{tr ? `${until} tarihine kadar ücretsiz geri alabilirsin.` : `Free to undo until ${until}.`}</ST> : null}
                  {agent.phase === 'ready' ? (
                    <>
                      <Btn kind="white" label={busy ? (tr ? 'Bir saniye…' : 'One moment…') : tr ? 'Onayla' : 'Approve'} onPress={() => void book()} id="home-approve" disabled={busy} />
                      <Btn kind="ghost" label={tr ? 'Başka seçenek' : 'Other option'} onPress={() => router.push('/plan/decide' as Href)} id="home-other" />
                    </>
                  ) : agent.phase === 'waiting_payment' ? (
                    <Btn kind="white" label={tr ? 'Onayı aç' : 'Open the OK'} onPress={() => agent.actionId && router.push(`/task/${VACATION_TASK_ID}/approve-payment?actionId=${encodeURIComponent(agent.actionId)}` as Href)} id="home-open" />
                  ) : agent.auto ? (
                    <>
                      <Btn kind="white" label={tr ? 'Harika' : 'Great'} onPress={() => toast(tr ? 'Süper! İyi tatiller dilerim.' : 'Lovely! Have a great holiday.')} id="home-great" />
                      <Btn kind="ghost" label={tr ? 'Geri al' : 'Undo'} onPress={() => void cancelBooking().then((ok) => ok && toast(tr ? 'Ücretsiz iptal ettim. Karar sende.' : 'Cancelled at no cost. Your call now.'))} id="stage-undo" />
                    </>
                  ) : (
                    <Btn kind="white" label={tr ? 'Gör' : 'See it'} onPress={() => router.push('/plan/decide' as Href)} id="home-see-booked" />
                  )}
                </>
              )}
            </View>
            {lastTask ? <ST f="medium" size={13} color={SIDE.sub}>{tr ? `Üzerinde çalışıyorum: ${lastTask}` : `On it: ${lastTask}`}</ST> : null}
            {items.length ? <ST f="medium" size={12} color={SIDE.sub}>{tr ? 'Diğer işler için sola kaydır →' : 'Swipe for the other jobs →'}</ST> : null}
            {footer}
          </ScrollView>

          {items.map((i) => {
            const s = itemStatus(i);
            const col = JOB_COLORS[i.id as JobId] ?? JOB_COLORS.meeting;
            return (
              <View key={i.id} style={{ width: pageW || undefined, gap: 10 }} testID={`home-job-${i.id}-${s}`}>
                <View style={[st.turn, { backgroundColor: col.tint }]}>
                  <View style={[st.jobIcon, { backgroundColor: col.main }]}><Ionicons name={i.icon} size={18} color={C.white} /></View>
                  <ST f="bold" size={16} lh={1.25} color={SIDE.ink}>{s === 'asks' ? (tr ? i.ask.tr : i.ask.en) : s === 'undone' ? (tr ? 'Geri aldım.' : 'Undone.') : tr ? i.done.tr : i.done.en}</ST>
                  {s === 'done' ? <ST f="semibold" size={12} color={col.main}>{tr ? `~${i.minutes} dk kazandın` : `~${i.minutes} min saved`}</ST> : null}
                  {s === 'done' ? (
                    <Btn kind="soft" label={tr ? 'Geri al' : 'Undo'} onPress={() => { undoItem(i.id); toast(tr ? 'Geri aldım.' : 'Undone.'); }} id={`home-undo-${i.id}`} />
                  ) : s === 'asks' ? (
                    <>
                      <Btn label={tr ? 'Yap' : 'Do it'} onPress={() => approveItem(i.id)} id={`home-yes-${i.id}`} />
                      <Btn kind="soft" label={tr ? 'Geç' : 'Skip'} onPress={() => skipItem(i.id)} id={`home-skip-${i.id}`} />
                    </>
                  ) : null}
                </View>
              </View>
            );
          })}
        </ScrollView>
      </View>

      <View style={st.dots}>
        {jobs.map((j, n) => <View key={j} style={[st.dot, n === page && { width: 18, backgroundColor: JOB_COLORS[j].main }]} />)}
      </View>
    </SideStage>
    {deckOpen && deckCards.current ? <SwipeDeck cards={deckCards.current} title={tr ? 'Seni bekleyenler' : 'Waiting for you'} closeLabel={tr ? 'Sonra bakarım' : 'Later'} onClose={closeDeck} /> : null}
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
  give: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: LAV, borderRadius: 30, paddingLeft: 20, paddingRight: 6, height: 60 },
  giveInput: { flex: 1, fontFamily: fonts.round, fontSize: 16, color: INK },
  giveMic: { width: 48, height: 48, borderRadius: 24, backgroundColor: VIOLET, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, backgroundColor: NIGHT },
  doneHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  count: { backgroundColor: SIDE.soft, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
  didRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  turn: { backgroundColor: SIDE.night, borderRadius: 20, padding: 14, gap: 8 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, marginBottom: 12 },
  tab: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, minHeight: 32, justifyContent: 'center' },
  jobIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  jobDot: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 5, justifyContent: 'center', paddingVertical: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D9D3F5' },
  tile: { flex: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10 },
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

/** "4 done" on Home (v5): Beemy on the left says how many; on the right what it did, each with Undo. */
export function DoneScreen() {
  const { language } = useApp();
  const tr = language === 'tr';
  const toast = useToast();
  const agent = useAgent();
  useBrief();
  const h = hotelById(agent.bookedId);
  const rows = ITEMS.filter((i) => itemStatus(i) !== 'skipped');
  const n = doneItems().length + (agent.phase === 'booked' ? 1 : 0);
  const mins = minutesSaved(agent.phase === 'booked');
  return (
    <SideStage testID="done" side={140} back label={tr ? 'Bu hafta' : 'This week'} line={tr ? `${n} iş bitti.` : `${n} done.`}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={[st.tile, { backgroundColor: SIDE.night }]}><ST f="semibold" size={12} color="#C9C3F5">{tr ? 'Kazandığın' : 'You saved'}</ST><ST f="bold" size={19} color={C.white}>{`${mins} ${tr ? 'dk' : 'min'}`}</ST></View>
          <View style={[st.tile, { backgroundColor: SIDE.soft }]}><ST f="semibold" size={12} color={SIDE.sub}>{tr ? 'Biten' : 'Done'}</ST><ST f="bold" size={19}>{tr ? `${n} iş` : `${n}`}</ST></View>
        </View>
        {agent.phase === 'booked' && h ? (
          <View style={st.didRow}>
            <Check />
            <ST f="bold" size={14} style={{ flex: 1 }}>{tr ? `${h.name} ayrıldı` : `${h.name} booked`}</ST>
          </View>
        ) : null}
        {rows.map((i) => {
          const s = itemStatus(i);
          return (
            <View key={i.id} style={st.didRow} testID={`done-${i.id}-${s}`}>
              <View style={[st.jobDot, { backgroundColor: s === 'undone' ? '#ECEAF3' : (JOB_COLORS[i.id as JobId] ?? JOB_COLORS.meeting).tint }]}><Ionicons name={s === 'undone' ? 'arrow-undo-outline' : s === 'asks' ? 'help' : i.icon} size={13} color={s === 'undone' ? C.muted : (JOB_COLORS[i.id as JobId] ?? JOB_COLORS.meeting).main} /></View>
              <ST f="bold" size={14} color={s === 'undone' ? C.muted : SIDE.ink} style={{ flex: 1 }}>{s === 'asks' ? (tr ? i.ask.tr : i.ask.en) : s === 'undone' ? (tr ? 'Geri aldım.' : 'Undone.') : tr ? i.done.tr : i.done.en}</ST>
              {s === 'done' ? (
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { undoItem(i.id); toast(tr ? 'Geri aldım.' : 'Undone.'); }} testID={`done-undo-${i.id}`}>
                  <ST f="bold" size={12} color={SIDE.violet}>{tr ? 'Geri al' : 'Undo'}</ST>
                </Pressable>
              ) : s === 'asks' ? (
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => approveItem(i.id)}><ST f="bold" size={12} color={SIDE.violet}>{tr ? 'Yap' : 'Do it'}</ST></Pressable>
              ) : null}
            </View>
          );
        })}
        <View style={{ marginTop: 8 }}><Btn kind="soft" label={tr ? 'Yetkilerim' : 'My limits'} onPress={() => router.push('/plan/rules' as Href)} id="done-limits" /></View>
      </ScrollView>
    </SideStage>
  );
}
