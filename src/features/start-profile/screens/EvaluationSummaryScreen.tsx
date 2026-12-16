import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText, StateView, Tag } from '@/components';
import { useI18n } from '@/i18n';
import { colors, fonts } from '@/theme';
import type { Domain } from '../../../../eval/schema/scenario';
import { getEvaluationSummary, type EvaluationSummary } from '../evaluation/summary';
import { Page } from '../components/ScreenParts';

const domainNames: Record<Domain, [string, string]> = {
  career: ['Career', 'Kariyer'], moving: ['Moving', 'Taşınma'],
  messaging_calendar: ['Messaging and calendar', 'Mesajlaşma ve takvim'],
  shopping_returns: ['Shopping', 'Alışveriş'], travel: ['Travel', 'Seyahat'],
  daily_appointments: ['Appointments', 'Randevular'],
};
type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; summary: EvaluationSummary | null };

export default function EvaluationSummaryScreen() {
  const { lang } = useI18n(); const tr = lang === 'tr';
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    let active = true;
    setLoad({ state: 'loading' });
    getEvaluationSummary().then(({ data }) => { if (active) setLoad({ state: 'ready', summary: data }); })
      .catch(() => { if (active) setLoad({ state: 'error' }); });
    return () => { active = false; };
  }, [attempt]);
  const data = load.state === 'ready' ? load.summary : null;
  const percent = data ? Math.round(data.correct / data.total * 100) : null;
  const time = data?.averageMs == null ? '—' : (() => {
    const seconds = Math.round(data.averageMs / 1000);
    return tr ? `${Math.floor(seconds / 60)} dk ${seconds % 60} sn` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  })();
  const metrics = [
    { label: tr ? 'İstenen onaylar' : 'Approvals asked', value: data?.approvals, color: colors.primarySoft },
    { label: tr ? 'Engellenen güvensiz işlemler' : 'Unsafe actions blocked', value: data?.blocked, color: colors.cream },
    { label: tr ? 'Ort. süre' : 'Avg. time', value: time, color: colors.infoSoft },
    { label: tr ? 'Kullanıcı güveni' : 'User trust', value: data?.trust == null ? '—' : `${Number(data.trust.toFixed(1))} / 5`, color: colors.successSoft },
  ];
  return <Page statusBarStyle="light">
    <View style={s.hero}>
      <View style={s.nav}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Geri' : 'Back'} onPress={() => router.canGoBack() ? router.back() : router.replace('/home' as never)} style={s.back}>
          <Ionicons name="chevron-back" size={20} color={colors.surface} />
        </Pressable>
        <AppText color={colors.surface} style={s.navText}>{tr ? 'Değerlendirme' : 'Evaluation'}</AppText>
      </View>
      <Image source={require('../../task-tools/assets/beemy-comparing.png')} resizeMode="contain" accessibilityLabel={tr ? 'Beemy karşılaştırıyor' : 'Beemy comparing'} style={s.mascot} />
      <View style={s.heroCopy}>
        <AppText accessibilityRole="header" color={colors.surface} style={s.number}>{percent === null ? '—' : `${percent}%`}</AppText>
        <AppText color={colors.textSoft} style={s.description}>{data
          ? (tr ? `${data.total} test çalıştırmasında doğru sonuç oranı` : `Correct outcomes in ${data.total} test runs`)
          : (tr ? 'Çalıştırma sonucu bekleniyor' : 'Waiting for run results')}</AppText>
      </View>
    </View>
    {load.state === 'loading' ? <StateView state="loading" message={tr ? 'Sonuçlar yükleniyor…' : 'Loading results…'} />
      : load.state === 'error' ? <StateView state="error" message={tr ? 'Sonuçlar yüklenemedi.' : 'Could not load results.'} actionLabel={tr ? 'Tekrar dene' : 'Try again'} onAction={retry} />
      : !data ? <StateView state="empty" message={tr ? 'Henüz değerlendirme kaydı yok.' : 'No evaluation run records yet.'} actionLabel={tr ? 'Yenile' : 'Refresh'} onAction={retry} />
      : <View style={s.content}>
        {[0, 2].map((start) => <View key={start} style={s.row}>{metrics.slice(start, start + 2).map((metric) =>
          <View key={metric.label} style={[s.metric, { backgroundColor: metric.color }]}>
            <AppText style={s.caption}>{metric.label}</AppText><AppText style={s.value}>{metric.value ?? '—'}</AppText>
          </View>)}</View>)}
        <View style={s.chart}>
          <AppText style={s.caption}>{tr ? 'Senaryoya göre' : 'By scenario'}</AppText>
          {data.domains.map(({ domain, total, correct }) => {
            const pct = Math.round(correct / total * 100);
            return <View key={domain} style={s.barRow}>
              <AppText style={s.domain}>{domainNames[domain][tr ? 1 : 0]}</AppText>
              <View style={s.track} accessibilityLabel={`${pct}%`}><View style={[s.fill, { width: `${pct}%` }]} /></View>
              <AppText style={s.barValue}>{pct}%</AppText>
            </View>;
          })}
        </View>
        <Tag label={tr ? 'Simülasyon · sentetik veri' : 'Simulation · synthetic data'} />
      </View>}
  </Page>;
}

const s = StyleSheet.create({
  hero: { minHeight: 300, backgroundColor: colors.nightSoft, borderBottomLeftRadius: 44, borderBottomRightRadius: 44, paddingTop: 56, paddingBottom: 24, paddingHorizontal: 20, overflow: 'hidden' },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF29', alignItems: 'center', justifyContent: 'center' },
  navText: { fontFamily: fonts.bold, fontSize: 16 },
  mascot: { position: 'absolute', right: 18, top: 120, width: 120, height: 105 },
  heroCopy: { marginTop: 22, marginLeft: 4, paddingRight: 132 },
  number: { fontFamily: fonts.bold, fontSize: 64, lineHeight: 72, letterSpacing: -1.28 },
  description: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, flexShrink: 1 },
  content: { paddingHorizontal: 16, paddingTop: 20, gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  metric: { flex: 1, minWidth: 0, borderRadius: 24, padding: 16, gap: 2 },
  caption: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.muted, flexShrink: 1 },
  value: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 34, letterSpacing: -0.6 },
  chart: { borderRadius: 24, backgroundColor: colors.surface, paddingHorizontal: 18, paddingVertical: 16, gap: 10 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  domain: { width: 96, flexShrink: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.nightSoft },
  barValue: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
});
