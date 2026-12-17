import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText, useToast } from '@/components';
import { useApp } from '../app-context';
import { rankOptions, readDecisionValues, saveDecisionValue } from '../data/personalization';
import { C } from '../components/ScreenParts';
import { DetailHeader, DetailPage, detailStyles as ds } from '../components/PersonalizationParts';
import { DragTrack } from '../components/DragTrack';

type SliderSpec = { title: string; left: string; right: string; labels: [string, string] };

export function decisionKeyboardValue(key: string, value: number): number | undefined {
  if (key === 'ArrowRight' || key === 'ArrowUp') return Math.min(100, value + 5);
  if (key === 'ArrowLeft' || key === 'ArrowDown') return Math.max(0, value - 5);
  if (key === 'Home') return 0;
  if (key === 'End') return 100;
  return undefined;
}
export function DecisionTwinScreen() {
  const { language } = useApp(); const tr = language === 'tr'; const toast = useToast();
  const [values, setValues] = useState(readDecisionValues);
  const labels: SliderSpec[] = [
    { title: tr ? 'Fiyat ve konfor' : 'Price vs comfort', left: tr ? 'Fiyat' : 'Price', right: tr ? 'Konfor' : 'Comfort', labels: tr ? ['Fiyata öncelik veriyor', 'Konforu seçiyor'] : ['Leans price', 'Leans comfort'] },
    { title: tr ? 'Hız ve tasarruf' : 'Speed vs savings', left: tr ? 'Hız' : 'Speed', right: tr ? 'Tasarruf' : 'Savings', labels: tr ? ['Hıza öncelik veriyor', 'Tasarrufu seçiyor'] : ['Leans speed', 'Leans savings'] },
    { title: tr ? 'Bana sor ve karar ver' : 'Ask me vs decide', left: tr ? 'Bana sor' : 'Ask me', right: tr ? 'Karar ver' : 'Decide', labels: tr ? ['Daha çok sor', 'Daha çok karar ver'] : ['Ask more', 'Decide more'] },
  ];
  const ranking = useMemo(() => rankOptions(values), [values]);
  // While dragging only the screen moves; the choice is saved (and the toast shown) when it is let go.
  const preview = (index: number, value: number) => setValues((v) => { const next = [...v] as typeof v; next[index] = Math.max(0, Math.min(100, value)); return next; });
  const update = (index: number, value: number) => { saveDecisionValue(index, value); setValues(readDecisionValues()); toast(tr ? 'Tercihiniz kaydedildi; örnek seçenek sırası güncellendi.' : 'Preference saved; the sample option ranking has updated.'); };
  const valueLabel = (index: number) => values[index] > 62 ? labels[index].labels[1] : values[index] < 38 ? labels[index].labels[0] : (tr ? 'Dengeli' : 'Balanced');
  const optionName = (id: string) => ({ budget: tr ? 'Ekonomik seçenek' : 'Budget option', direct: tr ? 'Direkt rota' : 'Direct route', flexible: tr ? 'Esnek bilet' : 'Flexible ticket' })[id] ?? id;
  return <DetailPage statusBarStyle="light">
    <DetailHeader title={tr ? 'Karar ikizim' : 'Decision twin'} heading={tr ? '10 seçimden 9’unda sizi anlıyorum' : 'I choose like you 9 out of 10 times'} height={320} dark mascot="decision-twin" mascotLabel={tr ? 'Beemy seçimleri karşılaştırıyor' : 'Beemy comparing choices'} mascotTop={128} flexibleHeading />
    <View style={s.content}>
      <View style={s.sliders}>{labels.map((item, index) => <View key={item.title} style={s.sliderRow}>
        <View style={s.sliderHeading}><AppText accessibilityRole="header" style={s.sliderTitle}>{item.title}</AppText><AppText style={s.valueLabel}>{valueLabel(index)}</AppText></View>
        <DragTrack value={values[index]} onMove={(v) => preview(index, v)} onDone={(v) => update(index, v)} focusable accessibilityRole="adjustable" accessibilityLabel={item.title} accessibilityHint={tr ? `${item.left} ile ${item.right} arasında ayarlayın.` : `Adjust between ${item.left} and ${item.right}.`} accessibilityValue={{ min: 0, max: 100, now: values[index], text: valueLabel(index) }} {...(Platform.OS === 'web' ? {
          'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': values[index], 'aria-valuetext': valueLabel(index),
          onKeyDown: (raw: unknown) => {
            const event = raw as { key: string; preventDefault: () => void };
            const next = decisionKeyboardValue(event.key, values[index]);
            if (next !== undefined) { event.preventDefault(); update(index, next); }
          },
        } : {})} accessibilityActions={[{ name: 'increment', label: tr ? 'Artır' : 'Increase' }, { name: 'decrement', label: tr ? 'Azalt' : 'Decrease' }]} onAccessibilityAction={(event) => update(index, values[index] + (event.nativeEvent.actionName === 'increment' ? 5 : -5))} style={s.trackTouch}>
          <View style={s.track}><View style={[s.trackFill, { width: `${values[index]}%` }]} /><View style={[s.knob, { left: `${values[index]}%` }]} /></View>
        </DragTrack>
        <View style={s.endLabels}><AppText style={s.endLabel}>{item.left}</AppText><AppText style={s.endLabel}>{item.right}</AppText></View>
      </View>)}</View>
      <View style={s.stats}>
        <View style={s.statCopy}><AppText style={s.statCaption}>{tr ? 'Son 30 gün' : 'Last 30 days'}</AppText><AppText accessibilityRole="header" style={s.statValue}>{tr ? '30 seçimin 27’si' : '27 of 30'}</AppText><AppText style={s.statCaption}>{tr ? 'seçiminizle eşleşti' : 'choices matched yours'}</AppText></View>
        <View style={s.bars} accessibilityLabel={tr ? '30 günlük eşleşme grafiği' : '30-day match chart'}>{[38, 50, 42, 58, 68, 72].map((height, i) => <View key={i} style={[s.bar, { height }, i === 5 && s.barActive]} />)}</View>
      </View>
      <AppText accessibilityLiveRegion="polite" style={s.ranking}>{tr ? `Örnek seçenek sırası: ${optionName(ranking[0].id)} ilk sırada.` : `Sample ranking: ${optionName(ranking[0].id)} comes first.`}</AppText>
      <AppText style={s.demo}>{tr ? 'Sıralama sentetik örnektir; diğer öneri ekranına henüz bağlı değil.' : 'The ranking is a synthetic preview; it is not yet connected to the recommendations screen.'}</AppText>
    </View>
  </DetailPage>;
}
export default DecisionTwinScreen;

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24, gap: 12 }, sliders: { backgroundColor: C.white, borderRadius: 26, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16, gap: 10 }, sliderRow: { gap: 4 }, sliderHeading: { flexDirection: 'row', minHeight: 24, alignItems: 'center', justifyContent: 'space-between', gap: 8 }, sliderTitle: { flex: 1, fontSize: 14, lineHeight: 20, fontFamily: 'PlusJakartaSans_600SemiBold' }, valueLabel: { fontSize: 13, fontFamily: 'PlusJakartaSans_700Bold', color: '#4B3FD6' }, trackTouch: { minHeight: 44, justifyContent: 'center', cursor: 'pointer' } as never, track: { height: 8, borderRadius: 4, backgroundColor: '#E7E4F0', position: 'relative', marginHorizontal: 1 }, trackFill: { height: 8, borderRadius: 4, backgroundColor: C.night }, knob: { position: 'absolute', top: -4, width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: C.night, backgroundColor: C.white, marginLeft: -11 }, endLabels: { flexDirection: 'row', justifyContent: 'space-between' }, endLabel: { fontSize: 12, lineHeight: 16, color: C.muted },
  stats: { minHeight: 100, borderRadius: 24, backgroundColor: C.cream, paddingHorizontal: 18, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, statCopy: { gap: 1 }, statCaption: { color: C.muted, fontSize: 12, lineHeight: 17 }, statValue: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 28, lineHeight: 34 }, bars: { height: 76, flexDirection: 'row', alignItems: 'flex-end', gap: 6 }, bar: { width: 12, borderRadius: 6, backgroundColor: '#E7E4F0' }, barActive: { backgroundColor: '#B98204' }, ranking: { minHeight: 22, fontSize: 13, lineHeight: 19, fontFamily: 'PlusJakartaSans_600SemiBold', color: C.night }, demo: { fontSize: 12, lineHeight: 16, color: C.muted },
});
