import { isDemo } from '@/edition';
import { useLiveSession } from '@/features/start-profile/lib/liveMode';
import { giveJob } from '../data/giveJob';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/components';
import { useApp } from '@/features/start-profile/app-context';
import { C } from '@/features/start-profile/components/ScreenParts';
import { firstName, greeting, useProfile } from '@/features/start-profile/lib/greeting';
import { fonts } from '@/theme/typography';
import { formatMoney } from '@/utils/formatMoney';
import { Btn, Check, GiveBar, SIDE, SideStage, T as ST } from '../components/SideStage';
import { SwipeDeck, type DeckCard } from '../components/SwipeDeck';
import { MINI } from '../components/minis';
import { TalkingBeemy } from '../components/TalkingBeemy';
import { approveItem, askingItems, doneItems, guessHelper, HELPERS, taskIdFor, ITEMS, itemStatus, minutesSaved, skipItem, undoItem, useBrief } from '../data/brief';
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
  const name = firstName(profile.name);
  return name ? `${greeting(new Date().getHours(), tr)}, ${name}` : greeting(new Date().getHours(), tr);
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

let greeted = false;
let deckSeen = false;

/** One thing Beemy did today, on its own coloured card with the helper who did it. */
function DidCard({ item, tr, toast }: { item: (typeof ITEMS)[number]; tr: boolean; toast: (m: string) => void }) {
  const s = itemStatus(item);
  const h = HELPERS[item.helper];
  const c = MINI[h.color];
  return (
    <View style={[st.did, { backgroundColor: s === 'undone' ? '#F1F0F5' : c.bg }]} testID={`home-job-${item.id}-${s}`}>
      <View style={st.didTop}>
        <Image source={c.src} style={st.didFace} accessibilityIgnoresInvertColors />
        <ST f="bold" size={12} color={s === 'undone' ? C.muted : c.ink} style={{ flex: 1 }}>{tr ? h.name.tr : h.name.en}</ST>
      </View>
      <ST f="bold" size={14} lh={1.3} color={s === 'undone' ? C.muted : SIDE.ink}>{s === 'asks' ? (tr ? item.ask.tr : item.ask.en) : s === 'undone' ? (tr ? 'Geri aldım.' : 'Undone.') : tr ? item.done.tr : item.done.en}</ST>
      {s === 'done' ? (
        <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Geri al' : 'Undo'} hitSlop={10} onPress={() => { undoItem(item.id); toast(tr ? 'Geri aldım.' : 'Undone.'); }} style={st.didLink} testID={`home-undo-${item.id}`}>
          <Ionicons name="arrow-undo" size={18} color={c.ink} />
        </Pressable>
      ) : s === 'asks' ? (
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Yap' : 'Do it'} hitSlop={10} onPress={() => approveItem(item.id)} style={[st.didLink, { backgroundColor: c.main }]} testID={`home-yes-${item.id}`}><Ionicons name="checkmark" size={18} color="#FFFFFF" /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Geç' : 'Skip'} hitSlop={10} onPress={() => skipItem(item.id)} style={st.didLink} testID={`home-skip-${item.id}`}><Ionicons name="close" size={18} color={C.muted} /></Pressable>
        </View>
      ) : null}
    </View>
  );
}

/**
 * 09 · Home, v5.2 (22 Dec, Ezgi): Beemy big on the left, cut off by the screen edge, saying one
 * sentence. On the right, the holiday first, then what Beemy's helpers did today as three coloured
 * cards one under the other ("Love Beemy: sent your love a good morning"). Touch Beemy to hear it,
 * hold it (or pull the handle all the way right) to talk. The box at the bottom hands Beemy a job.
 * When the app opens, what waits for you comes first as cards to swipe.
 */
export function StageHome(props: { footer?: React.ReactNode; deck?: boolean }) {
  return isDemo ? <DemoHome {...props} /> : <LiveHome />;
}

/**
 * 09 · Home in the working app (main, 22 Dec, Ezgi: "mainde çalışan versiyon"). The same stage, with no
 * sample world: Beemy greets you by name, shows the jobs you gave it (each opens its own task), your
 * inbox when a Google account is connected, and one card to turn live mode on when it is off.
 */
function LiveHome() {
  const { language } = useApp();
  const tr = language === 'tr';
  const toast = useToast();
  const brief = useBrief();
  const session = useLiveSession();
  const hello = useHello(tr);
  const jobs = brief.tasks;
  const line = jobs.length
    ? tr ? `${jobs.length} iş üzerinde çalışıyorum.` : `I'm on ${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'}.`
    : tr ? 'Bugün ne yapalım?' : 'What shall we do today?';
  useEffect(() => {
    if (greeted) return;
    greeted = true;
    void say(`${hello}. ${line}`, tr);
    // Only once when the app opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const give = (t: string) => {
    // 22 Dec (Hakan Hoca): no questions; the job opens already done, to edit if you want.
    const id = giveJob(t, tr ? 'tr' : 'en');
    if (id) {
      router.push(`/task/${id}/done` as Href);
      return;
    }
    void say(tr ? 'Tamam, buna bakıyorum.' : "OK, I'm on it.", tr);
    toast(tr ? 'Tamam, buna bakıyorum.' : "OK, I'm on it.");
  };
  return (
    <SideStage
      testID="stage"
      drag
      pose="home"
      label="Beemy"
      line={line}
      onBeemy={() => void say(`${hello}. ${line}`, tr)}
      onLongBeemy={() => router.push('/voice' as Href)}
      onSlideFull={() => router.push('/voice' as Href)}
      bottom={<GiveBar placeholder={tr ? 'Beemy’ye bir iş ver…' : 'Give Beemy a job…'} onGive={give} testID="home-give" />}
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
        {!session ? (
          <View style={[st.turn, { backgroundColor: SIDE.night }]} testID="home-live-off">
            <ST f="bold" size={17} color={C.white}>{tr ? 'Canlı mod kapalı' : 'Live mode is off'}</ST>
            <ST f="medium" size={13} color="#E4DEFF">{tr ? 'Google ile gir ya da erişim kodunu yaz; Beemy gerçek e-postan ve takviminle çalışsın.' : 'Sign in with Google or type the access code, so Beemy works with your real mail and calendar.'}</ST>
            <View style={st.icons}><Btn kind="white" icon="flash" label={tr ? 'Canlı modu aç' : 'Turn on live mode'} onPress={() => router.push('/profile/settings' as Href)} id="home-live-on" /></View>
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => router.push('/inbox' as Href)} style={[st.turn, { backgroundColor: MINI.blue.main }]} testID="home-inbox">
            <View style={st.didTop}>
              <Image source={MINI.blue.src} style={st.didFace} accessibilityIgnoresInvertColors />
              <ST f="bold" size={12} color="#FFFFFFD9" style={{ flex: 1 }}>{tr ? 'İş Beemy’n' : 'Work Beemy'}</ST>
            </View>
            <ST f="bold" size={17} color={C.white}>{tr ? 'Gelen kutun' : 'Your inbox'}</ST>
            <ST f="medium" size={13} color="#FFFFFFD9">{tr ? 'Son e-postalarını özetleyeyim, gerekirse cevabını hazırlarım.' : "I'll sum up your latest mail and draft replies when you need them."}</ST>
          </Pressable>
        )}

        <View style={[st.doneHead, { marginTop: 6 }]}>
          <ST f="bold" size={13} color={SIDE.sub}>{tr ? 'Senin işlerin' : 'Your jobs'}</ST>
          <View style={st.count}><ST f="bold" size={12} color={SIDE.night} lh={1.2}>{String(jobs.length)}</ST></View>
        </View>
        {jobs.length ? (
          jobs.slice(-5).reverse().map((j) => {
            const hp = HELPERS[guessHelper(j)];
            const c = MINI[hp.color];
            const id = taskIdFor(j);
            return (
              <Pressable key={j} accessibilityRole="button" disabled={!id} onPress={() => id && router.push(`/task/${id}/done` as Href)} style={[st.did, { backgroundColor: c.bg }]} testID="home-job">
                <View style={st.didTop}>
                  <Image source={c.src} style={st.didFace} accessibilityIgnoresInvertColors />
                  <ST f="bold" size={12} color={c.ink} style={{ flex: 1 }}>{tr ? hp.name.tr : hp.name.en}</ST>
                  {id ? <Ionicons name="chevron-forward" size={16} color={c.ink} /> : null}
                </View>
                <ST f="semibold" size={15} color={SIDE.ink}>{j}</ST>
              </Pressable>
            );
          })
        ) : (
          <ST f="medium" size={14} color={SIDE.sub}>{tr ? 'Henüz bir iş vermedin. Alttaki kutuya yaz ya da Beemy’ye dokunup söyle.' : 'No jobs yet. Type one below, or touch Beemy and say it.'}</ST>
        )}
      </ScrollView>
    </SideStage>
  );
}

function DemoHome({ footer, deck = false }: { footer?: React.ReactNode; deck?: boolean }) {
  const { language } = useApp();
  const tr = language === 'tr';
  const toast = useToast();
  const agent = useAgent();
  const brief = useBrief();
  const hello = useHello(tr);
  const [busy, setBusy] = useState(false);
  const [deckOpen, setDeckOpen] = useState(() => deck && !deckSeen);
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
    // 22 Dec (Hakan Hoca): no questions; the job opens already done, to edit if you want.
    const id = giveJob(t, tr ? 'tr' : 'en');
    if (id) {
      router.push(`/task/${id}/done` as Href);
      return;
    }
    void say(tr ? 'Tamam, buna bakıyorum.' : "OK, I'm on it.", tr);
    toast(tr ? 'Tamam, buna bakıyorum.' : "OK, I'm on it.");
  };
  const lastTask = brief.tasks[brief.tasks.length - 1];

  // What waits for you, as cards to swipe when the app opens.
  const travel = HELPERS.travel;
  const cards: DeckCard[] = [];
  if (agent.phase === 'ready') cards.push({ id: 'holiday', who: tr ? travel.name.tr : travel.name.en, color: travel.color, text: tr ? `${h.name} sana uygun.` : `${h.name} fits you.`, note: `${tr ? LEAVE.text.tr : LEAVE.text.en} · ${formatMoney(priceNow(h))}`, yes: { label: tr ? 'Onayla' : 'Approve', run: () => void book() }, no: { label: tr ? 'Sonra' : 'Later', run: () => undefined } });
  if (agent.phase === 'booked' && agent.auto) cards.push({ id: 'holiday', who: tr ? travel.name.tr : travel.name.en, color: travel.color, text: tr ? `${h.name} otelini ayırdım.` : `I booked ${h.name}.`, note: until ? (tr ? `${until} tarihine kadar ücretsiz iptal` : `Free to cancel until ${until}`) : undefined, yes: { label: tr ? 'Harika' : 'Great', run: () => undefined }, no: { label: tr ? 'Geri al' : 'Undo', run: () => void cancelBooking() } });
  for (const i of ITEMS) {
    const s0 = itemStatus(i);
    const hp = HELPERS[i.helper];
    const who = tr ? hp.name.tr : hp.name.en;
    if (s0 === 'asks') cards.push({ id: i.id, who, color: hp.color, text: tr ? i.ask.tr : i.ask.en, yes: { label: tr ? 'Yap' : 'Do it', run: () => approveItem(i.id) }, no: { label: tr ? 'Geç' : 'Skip', run: () => skipItem(i.id) } });
    else if (s0 === 'done') cards.push({ id: i.id, who, color: hp.color, text: tr ? i.done.tr : i.done.en, note: tr ? 'Bu sabah' : 'This morning', yes: { label: tr ? 'Tamam' : 'OK', run: () => undefined }, no: { label: tr ? 'Geri al' : 'Undo', run: () => undoItem(i.id) } });
  }
  // The stack is fixed when it opens, so answering a card doesn't reshuffle the ones after it.
  const deckCards = useRef<DeckCard[] | null>(null);
  if (deckOpen && !deckCards.current && cards.length) deckCards.current = cards;
  const closeDeck = () => {
    deckSeen = true;
    setDeckOpen(false);
  };

  return (
    <View style={{ flex: 1 }}>
      <SideStage
        testID="stage"
        drag
        pose={agent.phase === 'working' ? 'research' : 'home'}
        label="Beemy"
        line={homeHeadline(agent, tr)}
        onBeemy={() => void say(briefLine(agent, tr, hello), tr)}
        onLongBeemy={() => router.push('/voice' as Href)}
        onSlideFull={() => router.push('/voice' as Href)}
        bottom={<GiveBar placeholder={tr ? 'Beemy’ye bir iş ver…' : 'Give Beemy a job…'} onGive={give} testID="home-give" />}
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
          <View style={[st.turn, { backgroundColor: agent.phase === 'working' ? MINI.blue.main : SIDE.night }]} testID={`home-card-${agent.phase}`}>
            <View style={st.didTop}>
              <Image source={MINI.blue.src} style={st.didFace} accessibilityIgnoresInvertColors />
              <ST f="bold" size={12} color="#FFFFFFD9" style={{ flex: 1 }}>{agent.phase === 'working' ? (tr ? 'Tatil Beemy’n' : 'Travel Beemy') : agent.phase === 'booked' ? (tr ? 'Tatil Beemy’n' : 'Travel Beemy') : tr ? 'Senin sıran' : 'Your turn'}</ST>
            </View>
            {agent.phase === 'working' ? (
              <>
                <ST f="bold" size={17} color={C.white}>{tr ? 'Haziran tatili' : 'June holiday'}</ST>
                <ST f="medium" size={13} color="#FFFFFFD9">{tr ? (agent.current?.tr ?? '') : (agent.current?.en ?? '')}</ST>
                <View style={st.bar}><View style={[st.barFill, { width: `${Math.round((agent.steps.length / 8) * 100)}%` }]} /></View>
                <View style={st.icons}><Btn kind="white" icon="eye" label={tr ? 'Ne yaptığımı gör' : 'See what I’m doing'} onPress={() => router.push('/plan' as Href)} id="home-see" /></View>
              </>
            ) : (
              <>
                <ST f="bold" size={17} color={C.white}>{short}</ST>
                <ST f="medium" size={13} color="#C9C3F5">{`${tr ? '14–18 Haz' : '14–18 Jun'} · ${formatMoney(priceNow(h))}`}</ST>
                {agent.phase === 'booked' && agent.auto && until ? <ST f="medium" size={13} color="#E4DEFF">{tr ? `${until} tarihine kadar ücretsiz geri alabilirsin.` : `Free to undo until ${until}.`}</ST> : null}
                {agent.phase === 'ready' ? (
                  <View style={st.icons}>
                    <Btn kind="white" icon="checkmark" label={tr ? 'Onayla' : 'Approve'} onPress={() => void book()} id="home-approve" disabled={busy} />
                    <Btn kind="ghost" icon="swap-horizontal" label={tr ? 'Başka seçenek' : 'Other option'} onPress={() => router.push('/plan/decide' as Href)} id="home-other" />
                  </View>
                ) : agent.phase === 'waiting_payment' ? (
                  <View style={st.icons}><Btn kind="white" icon="lock-open" label={tr ? 'Onayı aç' : 'Open the OK'} onPress={() => agent.actionId && router.push(`/task/${VACATION_TASK_ID}/approve-payment?actionId=${encodeURIComponent(agent.actionId)}` as Href)} id="home-open" /></View>
                ) : agent.auto ? (
                  <View style={st.icons}>
                    <Btn kind="white" icon="heart" color="#E0457B" label={tr ? 'Harika' : 'Great'} onPress={() => toast(tr ? 'Süper! İyi tatiller dilerim.' : 'Lovely! Have a great holiday.')} id="home-great" />
                    <Btn kind="ghost" icon="arrow-undo" label={tr ? 'Geri al' : 'Undo'} onPress={() => void cancelBooking().then((ok) => ok && toast(tr ? 'Ücretsiz iptal ettim. Karar sende.' : 'Cancelled at no cost. Your call now.'))} id="stage-undo" />
                  </View>
                ) : (
                  <View style={st.icons}><Btn kind="white" icon="eye" label={tr ? 'Gör' : 'See it'} onPress={() => router.push('/plan/decide' as Href)} id="home-see-booked" /></View>
                )}
              </>
            )}
          </View>

          <Pressable accessibilityRole="button" onPress={() => router.push('/done' as Href)} style={[st.doneHead, { marginTop: 6 }]} testID="home-done">
            <ST f="bold" size={13} color={SIDE.sub}>{tr ? 'Bugün yaptıklarım' : 'Done today'}</ST>
            <View style={st.count}><ST f="bold" size={12} color={SIDE.night} lh={1.2}>{tr ? `${done} iş bitti` : `${done} done`}</ST></View>
          </Pressable>
          {items.slice(0, 3).map((i) => <DidCard key={i.id} item={i} tr={tr} toast={toast} />)}
          {lastTask ? <ST f="medium" size={13} color={SIDE.sub}>{tr ? `Üzerinde çalışıyorum: ${lastTask}` : `On it: ${lastTask}`}</ST> : null}
          {footer}
        </ScrollView>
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
  did: { borderRadius: 18, padding: 12, gap: 6 },
  didTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  didFace: { width: 24, height: 24, borderRadius: 12 },
  didLink: { alignSelf: 'flex-start', width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFFFFFB3', alignItems: 'center', justifyContent: 'center' },
  icons: { flexDirection: 'row', gap: 10, marginTop: 2 },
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
              <Image source={MINI[HELPERS[i.helper].color].src} style={[st.didFace, s === 'undone' && { opacity: 0.4 }]} accessibilityIgnoresInvertColors />
              <ST f="bold" size={14} color={s === 'undone' ? C.muted : SIDE.ink} style={{ flex: 1 }}>{s === 'asks' ? (tr ? i.ask.tr : i.ask.en) : s === 'undone' ? (tr ? 'Geri aldım.' : 'Undone.') : tr ? i.done.tr : i.done.en}</ST>
              {s === 'done' ? (
                <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Geri al' : 'Undo'} hitSlop={8} onPress={() => { undoItem(i.id); toast(tr ? 'Geri aldım.' : 'Undone.'); }} style={[st.didLink, { backgroundColor: SIDE.soft }]} testID={`done-undo-${i.id}`}>
                  <Ionicons name="arrow-undo" size={17} color={SIDE.violet} />
                </Pressable>
              ) : s === 'asks' ? (
                <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Yap' : 'Do it'} hitSlop={8} onPress={() => approveItem(i.id)} style={[st.didLink, { backgroundColor: SIDE.violet }]}><Ionicons name="checkmark" size={17} color="#FFFFFF" /></Pressable>
              ) : null}
            </View>
          );
        })}
        <View style={{ marginTop: 8 }}><Btn kind="soft" icon="shield-checkmark-outline" label={tr ? 'Yetkilerim' : 'My limits'} onPress={() => router.push('/plan/rules' as Href)} id="done-limits" /></View>
      </ScrollView>
    </SideStage>
  );
}
