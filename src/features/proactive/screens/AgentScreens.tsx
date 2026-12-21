import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useToast } from '@/components';
import { PhotoGallery } from '@/features/assistant/components/PhotoGallery';
import { useApp } from '@/features/start-profile/app-context';
import { C, Label } from '@/features/start-profile/components/ScreenParts';
import { formatMoney } from '@/utils/formatMoney';
import { ListenButton, LiveDot, StepRow, UndoBooking, s as parts } from '../components/AgentParts';
import { addTask, ALWAYS_ASKS, PERMS, permOn, resetBrief, setPerm, useBrief } from '../data/brief';
import { GiveBar, SIDE, SideStage, T as ST, type Pose } from '../components/SideStage';
import { agentLine, say } from '../speech';
import { bookHoliday, cancelDay, checksFor, hotelById, LEAVE, priceNow, ranking, restartVacationAgent, syncBooking, VACATION_TASK_ID, type Hotel } from '../data/vacation';
import { useAgent } from '../useAgent';

/**
 * v5 (21 Dec): the holiday screens use the same left-to-right layout as Home, with a narrower Beemy
 * so the hotel has room. The heading Beemy says sits at the top of the right side; where it makes
 * sense you can type a change for Beemy right there.
 */
function Shell({ title, heading, sub, listen, pose = 'home', give, children }: { title: string; heading: string; sub?: string; listen?: string; pose?: Pose; give?: { placeholder: string; onGive: (t: string) => void }; children: React.ReactNode }) {
  const { language } = useApp();
  const tr = language === 'tr';
  return (
    <SideStage side={112} back label={title} pose={pose} onBeemy={listen ? () => void say(listen, tr) : undefined} bottom={give ? <GiveBar placeholder={give.placeholder} onGive={give.onGive} testID="agent-give" /> : undefined}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={st.content}>
        <ST f="bold" size={22} lh={1.2} color={SIDE.night}>{heading}</ST>
        {sub ? <ST f="medium" size={13} color={SIDE.sub}>{sub}</ST> : null}
        {listen ? <View><ListenButton text={listen} tr={tr} /></View> : null}
        {children}
      </ScrollView>
    </SideStage>
  );
}

/** What Beemy did on its own for the holiday, as it happens. */
export function AgentActivityScreen() {
  const { language } = useApp();
  const tr = language === 'tr';
  const toast = useToast();
  const agent = useAgent();
  const steps = [...agent.steps].reverse();
  return (
    <Shell
      title={tr ? 'Haziran tatilin' : 'Your June holiday'}
      heading={agent.phase === 'working' ? (tr ? 'Arka planda çalışıyorum' : 'Working in the background') : tr ? 'Gerisini ben hallettim' : 'I did the groundwork'}
      sub={tr ? 'Sana sormadan yaptıklarım. Sınırlarının dışındaki her şey sana gelir.' : 'What I did without asking you. Anything outside your limits comes to you.'}
      pose={agent.phase === 'working' ? 'research' : 'home'}
      give={{ placeholder: tr ? 'Eklemek istediğin bir şey var mı?' : 'Anything to add?', onGive: (t) => { addTask(tr ? `Tatil: ${t}` : `Holiday: ${t}`); toast(tr ? 'Tamam, bunu da hesaba katıyorum.' : 'OK, I’ll take that into account.'); } }}
    >
        {agent.phase === 'working' ? (
          <View style={[parts.card, { backgroundColor: C.lavender }]} testID="agent-now">
            <View style={parts.pill}><LiveDot /><Label color={C.night} size={12} weight="700">{tr ? 'Şu an' : 'Now'}</Label></View>
            <Label size={17} weight="700">{agent.current ? (tr ? agent.current.tr : agent.current.en) : ''}</Label>
          </View>
        ) : agent.phase !== 'booked' ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/plan/decide' as Href)} style={st.primary}>
            <Label color={C.white} size={16} weight="700" center>{tr ? 'Kararını ver' : 'Make your choice'}</Label>
          </Pressable>
        ) : null}
        <View style={st.card}>
          {steps.map((step, i) => <StepRow key={step.id} step={step} tr={tr} last={i === steps.length - 1} />)}
        </View>
        <Pressable accessibilityRole="button" onPress={() => { resetBrief(); void restartVacationAgent(); }} style={st.link}>
          <Label color={C.muted} size={13} center>{tr ? 'Demoyu baştan başlat' : 'Start the demo again'}</Label>
        </Pressable>
    </Shell>
  );
}

const CAPTION_TR: Record<string, string> = { 'Sea view': 'Deniz manzarası', Pool: 'Havuz', Room: 'Oda', Breakfast: 'Kahvaltı', Garden: 'Bahçe', Harbour: 'Liman' };

function HotelCard({ h, tr, primary, detailed = true }: { h: Hotel; tr: boolean; primary: boolean; detailed?: boolean }) {
  const checks = checksFor(h);
  const photos = tr ? h.photos.map((p) => ({ ...p, caption: CAPTION_TR[p.caption] ?? p.caption })) : h.photos;
  const drop = h.prices[0] - priceNow(h);
  return (
    <View style={st.card} testID={`hotel-${h.id}`}>
      {primary ? (
        <PhotoGallery kind="hotel" photos={photos} texts={{ photo: (n, total) => (tr ? `Fotoğraf ${n}/${total}` : `Photo ${n} of ${total}`), prev: tr ? 'Önceki' : 'Previous', next: tr ? 'Sonraki' : 'Next', sample: tr ? 'Örnek fotoğraf · Unsplash' : 'Sample photo · Unsplash' }} height={190} />
      ) : null}
      <View style={parts.meta}>
        <View style={{ flex: 1, gap: 2 }}>
          <Label size={20} weight="700">{h.name}</Label>
          <Label color={C.muted} size={13}>{`${tr ? h.place.tr : h.place.en} · ${tr ? LEAVE.text.tr : LEAVE.text.en}`}</Label>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Label size={20} weight="700">{formatMoney(priceNow(h))}</Label>
          {drop > 0 ? <Label color="#067647" size={12} weight="700">{`−${formatMoney(drop)}`}</Label> : null}
        </View>
      </View>
      {!detailed ? (
        <View style={st.chips}>
          {checks.filter((c) => c.ok).slice(0, 3).map((c, i) => (
            <View key={i} style={st.chip}><Ionicons name="checkmark" size={14} color="#067647" /><Label size={13} weight="700">{short(c, tr)}</Label></View>
          ))}
        </View>
      ) : null}
      {detailed ? <Label color={C.muted} size={12}>{tr ? '4 gece otel ve ulaşım, toplam' : '4 nights and travel, in total'}</Label> : null}
      {detailed ? <View style={st.checks}>
        {checks.map((c, i) => (
          <View key={i} style={st.check}>
            <Ionicons name={c.ok ? 'checkmark-circle' : 'close-circle'} size={18} color={c.ok ? '#12B76A' : '#D92D20'} />
            <Label size={14} style={{ flex: 1 }}>{tr ? c.text.tr : c.text.en}</Label>
            <Label color={C.muted} size={11}>{tr ? c.source.tr : c.source.en}</Label>
          </View>
        ))}
      </View> : null}
    </View>
  );
}

/** A check in two or three words, for the chips ("Sea view", "Free cancellation", "Direct flight"). */
function short(c: { text: { en: string; tr: string } }, tr: boolean): string {
  const t = c.text.en.toLowerCase();
  if (t.includes('sea')) return tr ? 'Deniz manzarası' : 'Sea view';
  if (t.includes('cancel')) return tr ? 'Ücretsiz iptal' : 'Free cancellation';
  if (t.includes('direct')) return tr ? 'Direkt uçuş' : 'Direct flight';
  if (t.includes('budget')) return tr ? 'Bütçende' : 'In budget';
  if (t.includes('breakfast')) return tr ? 'Kahvaltı dahil' : 'Breakfast';
  return tr ? c.text.tr : c.text.en;
}

/** The one decision: the pick, why it fits, the runner-up; booking goes to 37. */
export function AgentDecisionScreen() {
  const { language } = useApp();
  const tr = language === 'tr';
  const toast = useToast();
  const agent = useAgent();
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState(false);
  // Back from 37: was the payment approved?
  useFocusEffect(useCallback(() => { void syncBooking(); }, []));
  const { pick, alt } = ranking();
  const booked = hotelById(agent.bookedId);

  if (agent.phase === 'working') {
    return (
      <Shell title={tr ? 'Haziran tatilin' : 'Your June holiday'} heading={tr ? 'Henüz hazır değil' : 'Not ready yet'} sub={tr ? 'Araştırmayı bitirince tek kararla geleceğim.' : 'I will come back with one choice when I am done.'} pose="research">
        <ActivityIndicator color={C.night} />
      </Shell>
    );
  }

  const book = async (h: Hotel) => {
    setBusy(true);
    try {
      const out = await bookHoliday(h.id);
      if (out.kind === 'approve') router.push(`/task/${VACATION_TASK_ID}/approve-payment?actionId=${encodeURIComponent(out.actionId)}` as Href);
      else if (out.kind === 'blocked') toast(out.reason ?? (tr ? 'Engellendi' : 'Blocked'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title={tr ? 'Senden tek bir karar' : 'One decision for you'}
      heading={booked ? (tr ? 'Tatilin hazır' : 'Your holiday is set') : tr ? 'Bunu sana uygun buldum' : 'I found this for you'}
      sub={booked ? (tr ? 'Rezerve ettim, takvimine ekledim.' : 'Booked and added to your calendar.') : tr ? 'Neden uygun olduğunu dinle.' : 'Listen to why it fits you.'}
      listen={agentLine(agent, tr)}
      give={booked ? undefined : { placeholder: tr ? 'Başka bir isteğin varsa yaz…' : 'Want something else? Type it…', onGive: (t) => { addTask(tr ? `Tatil: ${t}` : `Holiday: ${t}`); toast(tr ? 'Tamam, buna göre yeniden bakıyorum.' : 'OK, I’ll look again with that in mind.'); } }}
    >
        <HotelCard h={booked ?? pick} tr={tr} primary detailed={details} />
        {booked ? (
          <View style={[parts.card, { backgroundColor: '#E4F6EF' }]} testID="decision-booked">
            <View style={parts.pill}><Ionicons name="checkmark-circle" size={16} color="#067647" /><Label color="#067647" size={12} weight="700">{tr ? 'Rezerve edildi' : 'Booked'}</Label></View>
            <Label color={C.muted} size={14}>{tr ? `${LEAVE.text.tr}. Takvimine ekledim.` : `${LEAVE.text.en}. In your calendar.`}</Label>
            {agent.auto && cancelDay(booked, language) ? <UndoBooking until={cancelDay(booked, language)!} tr={tr} /> : null}
          </View>
        ) : (
          <>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void book(pick)} style={[st.primary, busy && { opacity: 0.7 }]} testID="decision-book">
              {busy ? <ActivityIndicator color={C.white} /> : <Label color={C.white} size={16} weight="700" center>{tr ? `Rezerve et · ${formatMoney(priceNow(pick))}` : `Book · ${formatMoney(priceNow(pick))}`}</Label>}
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => { toast(tr ? 'Tamam, fiyatı izlemeye devam ediyorum.' : 'OK, I will keep watching the price.'); router.canGoBack() ? router.back() : router.replace('/home' as Href); }} style={st.link}>
              <Label color={C.night} size={15} weight="700" center>{tr ? 'Şimdilik bekle' : 'Not now'}</Label>
            </Pressable>
          </>
        )}
        <Pressable accessibilityRole="button" onPress={() => setDetails((x) => !x)} style={st.link} testID="decision-details">
          <Label color={C.muted} size={13} center>{details ? (tr ? 'Detayları gizle' : 'Hide details') : tr ? 'Detaylar' : 'Details'}</Label>
        </Pressable>
        {details ? (
          <>
            {alt && !booked ? (
              <>
                <Label color={C.muted} size={13}>{tr ? 'Diğer seçenek' : 'The other option'}</Label>
                <HotelCard h={alt} tr={tr} primary={false} />
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void book(alt)} style={st.secondary}>
                  <Label color={C.night} size={15} weight="700" center>{tr ? `Bunu rezerve et · ${formatMoney(priceNow(alt))}` : `Book this one · ${formatMoney(priceNow(alt))}`}</Label>
                </Pressable>
              </>
            ) : null}
            <Pressable accessibilityRole="button" onPress={() => router.push('/plan' as Href)} style={st.link}>
              <Label color={C.primary} size={13} weight="700" center>{tr ? 'Bunu nasıl buldum? Adım adım' : 'How I found it, step by step'}</Label>
            </Pressable>
          </>
        ) : null}
    </Shell>
  );
}

/**
 * v2 · Your limits: what Beemy may do without asking (an "intent mandate", as AP2 calls it), set once.
 * Turning one off makes Beemy ask instead. A short fixed list says what it never does alone.
 */
export function RulesScreen() {
  const { language } = useApp();
  const tr = language === 'tr';
  useBrief();
  const toast = useToast();
  return (
    <Shell
      title={tr ? 'Yetkilerin' : 'Your limits'}
      heading={tr ? 'Bunları sana sormadan yaparım' : 'I do these without asking'}
      sub={tr ? 'Her birini bir kez ayarlarsın. Yaptığım her şeyi geri alabilirsin.' : 'You set each one once. You can undo anything I do.'}
    >
        <View style={st.card}>
          {PERMS.map((p, i) => (
            <View key={p.id} style={[st.permRow, i > 0 && st.permLine]} testID={`perm-${p.id}`}>
              <View style={parts.icon}><Ionicons name={p.icon} size={17} color={C.night} /></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Label size={15} weight="700">{tr ? p.title.tr : p.title.en}</Label>
                <Label color={C.muted} size={12}>{tr ? p.limit.tr : p.limit.en}</Label>
              </View>
              <Switch
                accessibilityLabel={tr ? p.title.tr : p.title.en}
                value={permOn(p.id)}
                onValueChange={(on) => {
                  setPerm(p.id, on);
                  toast(on ? (tr ? 'Tamam, bunu sormadan yaparım.' : 'OK, I will do this without asking.') : tr ? 'Tamam, bundan sonra önce sana sorarım.' : 'OK, I will ask you first from now on.');
                }}
                trackColor={{ true: C.violet, false: C.line }}
                testID={`perm-switch-${p.id}`}
              />
            </View>
          ))}
        </View>
        <Label color={C.muted} size={13}>{tr ? 'Bunlar için her zaman sana sorarım' : 'I always ask you first for'}</Label>
        <View style={st.card}>
          {ALWAYS_ASKS.map((a, i) => (
            <View key={i} style={[st.permRow, i > 0 && st.permLine]}>
              <Ionicons name="hand-left-outline" size={18} color={C.amber} />
              <Label size={14} style={{ flex: 1 }}>{tr ? a.tr : a.en}</Label>
            </View>
          ))}
        </View>
        <Label color={C.muted} size={12} center>{tr ? 'Tatil yetkisini değiştirirsen bir sonraki planda geçerli olur.' : 'A change to the holiday limit applies from the next plan.'}</Label>
    </Shell>
  );
}

const st = StyleSheet.create({
  permRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  permLine: { borderTopWidth: 1, borderTopColor: C.line },
  hero: { minHeight: 300, backgroundColor: C.night, borderBottomLeftRadius: 44, borderBottomRightRadius: 44, paddingTop: 64, paddingHorizontal: 24, paddingBottom: 28, gap: 6 },
  back: { position: 'absolute', top: 16, left: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  mascot: { position: 'absolute', right: 4, bottom: 12 },
  content: { paddingBottom: 24, gap: 12 },
  card: { backgroundColor: SIDE.soft, borderRadius: 22, padding: 14, gap: 10 },
  checks: { gap: 8, marginTop: 4 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#E4F6EF', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  primary: { minHeight: 56, borderRadius: 28, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  secondary: { minHeight: 52, borderRadius: 26, backgroundColor: C.lavender, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  link: { paddingVertical: 10 },
});
