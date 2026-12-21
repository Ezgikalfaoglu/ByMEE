import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useToast } from '@/components';
import { PhotoGallery } from '@/features/assistant/components/PhotoGallery';
import { useApp } from '@/features/start-profile/app-context';
import { C, Label, Mascot, Page } from '@/features/start-profile/components/ScreenParts';
import { formatMoney } from '@/utils/formatMoney';
import { LiveDot, StepRow, s as parts } from '../components/AgentParts';
import { bookHoliday, checksFor, hotelById, LEAVE, priceNow, ranking, restartVacationAgent, syncBooking, VACATION_TASK_ID, type Hotel } from '../data/vacation';
import { useAgent } from '../useAgent';

function Hero({ title, heading, sub }: { title: string; heading: string; sub: string }) {
  const { language } = useApp();
  return (
    <View style={st.hero}>
      <Pressable accessibilityRole="button" accessibilityLabel={language === 'tr' ? 'Geri' : 'Back'} hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.replace('/home' as Href))} style={st.back}>
        <Ionicons name="chevron-back" size={20} color={C.white} />
      </Pressable>
      <Label color={C.soft} size={14}>{title}</Label>
      <Label color={C.white} size={27} weight="700" style={{ maxWidth: 230 }}>{heading}</Label>
      <Label color={C.soft} size={14} style={{ maxWidth: 220 }}>{sub}</Label>
      <Mascot mood="home" width={140} style={st.mascot} />
    </View>
  );
}

/** What Beemy did on its own for the holiday, as it happens. */
export function AgentActivityScreen() {
  const { language } = useApp();
  const tr = language === 'tr';
  const agent = useAgent();
  const steps = [...agent.steps].reverse();
  return (
    <Page>
      <Hero
        title={tr ? 'Haziran tatilin' : 'Your June holiday'}
        heading={agent.phase === 'working' ? (tr ? 'Arka planda çalışıyorum' : 'Working in the background') : tr ? 'Gerisini ben hallettim' : 'I did the groundwork'}
        sub={tr ? 'Sana soru sormadan yaptıklarım. Para ve rezervasyon için her zaman sana gelirim.' : 'What I did without asking you. Money and bookings always come to you.'}
      />
      <View style={st.content}>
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
        <Pressable accessibilityRole="button" onPress={() => void restartVacationAgent()} style={st.link}>
          <Label color={C.muted} size={13} center>{tr ? 'Demoyu baştan başlat' : 'Start the demo again'}</Label>
        </Pressable>
      </View>
    </Page>
  );
}

const CAPTION_TR: Record<string, string> = { 'Sea view': 'Deniz manzarası', Pool: 'Havuz', Room: 'Oda', Breakfast: 'Kahvaltı', Garden: 'Bahçe', Harbour: 'Liman' };

function HotelCard({ h, tr, primary }: { h: Hotel; tr: boolean; primary: boolean }) {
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
      <Label color={C.muted} size={12}>{tr ? '4 gece otel ve ulaşım, toplam' : '4 nights and travel, in total'}</Label>
      <View style={st.checks}>
        {checks.map((c, i) => (
          <View key={i} style={st.check}>
            <Ionicons name={c.ok ? 'checkmark-circle' : 'close-circle'} size={18} color={c.ok ? '#12B76A' : '#D92D20'} />
            <Label size={14} style={{ flex: 1 }}>{tr ? c.text.tr : c.text.en}</Label>
            <Label color={C.muted} size={11}>{tr ? c.source.tr : c.source.en}</Label>
          </View>
        ))}
      </View>
    </View>
  );
}

/** The one decision: the pick, why it fits, the runner-up; booking goes to 37. */
export function AgentDecisionScreen() {
  const { language } = useApp();
  const tr = language === 'tr';
  const toast = useToast();
  const agent = useAgent();
  const [busy, setBusy] = useState(false);
  const [showAlt, setShowAlt] = useState(false);
  // Back from 37: was the payment approved?
  useFocusEffect(useCallback(() => { void syncBooking(); }, []));
  const { pick, alt } = ranking();
  const booked = hotelById(agent.bookedId);

  if (agent.phase === 'working') {
    return (
      <Page>
        <Hero title={tr ? 'Haziran tatilin' : 'Your June holiday'} heading={tr ? 'Henüz hazır değil' : 'Not ready yet'} sub={tr ? 'Araştırmayı bitirince tek kararla geleceğim.' : 'I will come back with one choice when I am done.'} />
        <View style={st.content}><ActivityIndicator color={C.night} /></View>
      </Page>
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
    <Page>
      <Hero
        title={tr ? 'Senden tek bir karar' : 'One decision for you'}
        heading={booked ? (tr ? 'Tatilin hazır' : 'Your holiday is set') : tr ? 'Bunu sana uygun buldum' : 'I found this for you'}
        sub={booked ? (tr ? 'Rezerve ettim, takvimine ekledim.' : 'Booked and added to your calendar.') : tr ? 'Öğrendiklerime göre seçtim. Sen onaylamadan hiçbir şey rezerve edilmez.' : 'Picked from what I learned about you. Nothing is booked until you say so.'}
      />
      <View style={st.content}>
        {booked ? (
          <View style={[parts.card, { backgroundColor: '#E4F6EF' }]} testID="decision-booked">
            <View style={parts.pill}><Ionicons name="checkmark-circle" size={16} color="#067647" /><Label color="#067647" size={12} weight="700">{tr ? 'Rezerve edildi' : 'Booked'}</Label></View>
            <Label size={18} weight="700">{booked.name}</Label>
            <Label color={C.muted} size={14}>{tr ? `${LEAVE.text.tr}. Takvimine ekledim; otelin onayı e-postana gelecek.` : `${LEAVE.text.en}. Added to your calendar; the hotel's confirmation will come to your e-mail.`}</Label>
          </View>
        ) : null}
        <HotelCard h={booked ?? pick} tr={tr} primary />
        {!booked ? (
          <>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void book(pick)} style={[st.primary, busy && { opacity: 0.7 }]} testID="decision-book">
              {busy ? <ActivityIndicator color={C.white} /> : <Label color={C.white} size={16} weight="700" center>{tr ? `Rezerve et · ${formatMoney(priceNow(pick))}` : `Book · ${formatMoney(priceNow(pick))}`}</Label>}
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => { toast(tr ? 'Tamam, fiyatı izlemeye devam ediyorum.' : 'OK, I will keep watching the price.'); router.canGoBack() ? router.back() : router.replace('/home' as Href); }} style={st.secondary}>
              <Label color={C.night} size={15} weight="700" center>{tr ? 'Şimdilik bekle, fiyatı izle' : 'Not now, keep watching'}</Label>
            </Pressable>
            {alt ? (
              <Pressable accessibilityRole="button" onPress={() => setShowAlt((x) => !x)} style={st.link}>
                <Label color={C.primary} size={14} weight="700" center>{showAlt ? (tr ? 'Diğer seçeneği gizle' : 'Hide the other option') : tr ? 'Diğer seçeneği gör' : 'See the other option'}</Label>
              </Pressable>
            ) : null}
            {alt && showAlt ? (
              <>
                <HotelCard h={alt} tr={tr} primary={false} />
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void book(alt)} style={st.secondary}>
                  <Label color={C.night} size={15} weight="700" center>{tr ? `Bunu rezerve et · ${formatMoney(priceNow(alt))}` : `Book this one · ${formatMoney(priceNow(alt))}`}</Label>
                </Pressable>
              </>
            ) : null}
          </>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => router.push('/plan' as Href)} style={st.link}>
          <Label color={C.muted} size={13} center>{tr ? 'Bunu nasıl buldum? Adım adım gör' : 'How did I find this? See every step'}</Label>
        </Pressable>
      </View>
    </Page>
  );
}

const st = StyleSheet.create({
  hero: { minHeight: 300, backgroundColor: C.night, borderBottomLeftRadius: 44, borderBottomRightRadius: 44, paddingTop: 64, paddingHorizontal: 24, paddingBottom: 28, gap: 6 },
  back: { position: 'absolute', top: 16, left: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  mascot: { position: 'absolute', right: 4, bottom: 12 },
  content: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 32, gap: 12 },
  card: { backgroundColor: C.white, borderRadius: 26, padding: 18, gap: 10 },
  checks: { gap: 8, marginTop: 4 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primary: { minHeight: 56, borderRadius: 28, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  secondary: { minHeight: 52, borderRadius: 26, backgroundColor: C.lavender, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  link: { paddingVertical: 10 },
});
