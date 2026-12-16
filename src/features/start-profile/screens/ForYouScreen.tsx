import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, useToast } from '@/components';
import { approveNow, proposeNow } from '@/execution';
import type { Decision, ProposedAction } from '@/execution/types';
import { useApp } from '../app-context';
import { dismissInsight, displayInsight, readInsights, readSourceItems, type InsightItem } from '../data/personalization';
import { C, TextLink } from '../components/ScreenParts';
import { DetailHeader, DetailPage, detailStyles as ds } from '../components/PersonalizationParts';

const tint = { save: C.cream, price: C.lavender, routine: C.white } as const;
const tagColor = { save: '#795500', price: '#4B3FD6', routine: '#066641' } as const;
type ReviewState = { item: InsightItem; action: ProposedAction; decision: Decision; completed: boolean };

export function ForYouScreen() {
  const { language } = useApp(); const tr = language === 'tr'; const toast = useToast();
  const [cards, setCards] = useState(readInsights); const [connectedCount, setConnectedCount] = useState(readSourceItems().filter((x) => x.connected).length); const [review, setReview] = useState<ReviewState | null>(null);
  const refresh = () => { setCards(readInsights()); setConnectedCount(readSourceItems().filter((x) => x.connected).length); };
  const defer = (item: InsightItem) => { dismissInsight(item.id); refresh(); toast(tr ? 'Bu öneriyi 7 gün boyunca gizleyeceğim.' : 'I’ll hide this suggestion for 7 days.'); };
  const startReview = (item: InsightItem) => {
    const kind = item.kind === 'price' ? 'book' : item.kind === 'save' ? 'pay' : 'calendar_add';
    const action: ProposedAction = {
      id: `recommend-${item.id}-${Date.now()}`, taskId: `profile-${item.id}`, type: kind,
      title: item.title, ...(kind === 'pay' || kind === 'book' ? { amount: item.kind === 'price' ? 650 : 89 } : {}),
      recipient: item.kind === 'price' ? 'Kamil Koç' : item.kind === 'save' ? 'Spotify and iCloud' : 'Personal calendar',
      data: [], payload: { recommendationId: item.id, simulation: true }, proposedBy: kind === 'calendar_add' ? 'calendar' : kind === 'book' ? 'booking' : 'payments',
    };
    try {
      const decision = proposeNow(action);
      setReview({ item, action, decision, completed: decision.result === 'allowed' });
    } catch {
      toast(tr ? 'Öneri incelenemedi. Tekrar deneyin.' : 'Could not review this suggestion. Please try again.');
    }
  };
  const approve = () => {
    if (!review || review.decision.result !== 'needs_approval') return;
    try { approveNow(review.action.id, 'tap'); setReview({ ...review, completed: true }); }
    catch { toast(tr ? 'İşlem tamamlanmadı. Hiçbir şey yapılmadı.' : 'The action did not complete. Nothing was done.'); }
  };
  const reviewText = (decision: Decision) => decision.result === 'blocked'
    ? (tr ? `İzin kuralı engelledi: ${decision.reason}` : `Your permission rule blocked this: ${decision.reason}`)
    : decision.result === 'allowed'
      ? (tr ? 'Kuralınız bu işlemi izinli kılıyor. Yalnızca simülasyon kaydı oluşturuldu; gerçek işlem yapılmadı.' : 'Your rule allows this action. A simulation record was created; no real action was taken.')
      : (tr ? 'Devam etmeden önce açık onayınız gerekiyor. Onay verirseniz yalnızca sentetik işlem kaydedilir.' : 'Your explicit approval is required. Approving records only a synthetic action; nothing real is booked, paid, or added.');
  const labels: Record<InsightItem['kind'], string> = { save: tr ? 'Tasarruf' : 'Save', price: tr ? 'Fiyat düştü' : 'Price drop', routine: tr ? 'Rutin' : 'Routine' };
  const noSources = connectedCount === 0;
  return <DetailPage>
    <DetailHeader title={tr ? 'Size özel' : 'For you'} heading={tr ? `${cards.length} şey fark ettim` : `I noticed ${cards.length} things`} note={tr ? 'Küçük kazançlarla ilgilenebilirim.' : 'Small wins I can take care of.'} tint="#E6F0FD" mascot="for-you" mascotLabel={tr ? 'Beemy araştırıyor' : 'Beemy researching'} height={250} noteTop={200} mascotTop={104} backHref="/home" flexibleHeading />
    <View style={s.content}>
      {noSources ? <View style={s.empty}><Ionicons name="globe-outline" size={24} color={C.muted} /><AppText style={s.emptyText}>{tr ? 'Öneriler için bağlı bir kaynak gerekiyor.' : 'Connect a source to see recommendations.'}</AppText><TextLink label={tr ? 'Kaynakları yönet' : 'Manage sources'} onPress={() => router.push('/profile/sources' as never)} /></View> : cards.length ? cards.map((item) => { const shown = displayInsight(item, tr); return <View key={item.id} style={[s.card, { backgroundColor: tint[item.kind] }]} accessible accessibilityLabel={tr ? `${labels[item.kind]} · bağlı kaynaklardan alınan örnek öneri` : `${labels[item.kind]} · sample recommendation from connected sources`}>
        {shown.amount ? <View style={s.tag}><AppText style={[s.tagText, { color: tagColor[item.kind] }]}>{shown.amount}</AppText></View> : <AppText style={[s.kind, { color: tagColor[item.kind] }]}>{labels[item.kind]}</AppText>}
        <AppText accessibilityRole="header" style={s.title}>{shown.title}</AppText><AppText style={s.detail}>{shown.detail}</AppText>
        <View style={s.actions}><Pressable accessibilityRole="button" onPress={() => startReview(shown)} style={({ pressed }) => [s.primary, pressed && ds.pressed]}><AppText style={s.primaryText}>{shown.action}</AppText></Pressable><Pressable accessibilityRole="button" onPress={() => item.id === 'price' ? toast(tr ? 'Takip sürüyor; henüz rezervasyon yapılmadı.' : 'Price watching continues; nothing was booked.') : defer(item)} style={s.secondary}><AppText style={s.secondaryText}>{shown.secondary}</AppText></Pressable></View>
      </View>; }) : <View style={s.empty}><AppText style={s.emptyText}>{tr ? 'Şimdilik yeni öneri yok.' : 'There are no new suggestions right now.'}</AppText></View>}
    </View>
    <Modal visible={Boolean(review)} transparent animationType="fade" onRequestClose={() => setReview(null)}>
      {review ? <View style={s.shade}><View style={s.dialog}><AppText accessibilityRole="header" style={s.dialogTitle}>{review.completed ? (tr ? 'Simülasyon tamamlandı' : 'Simulation recorded') : review.decision.result === 'blocked' ? (tr ? 'İşlem engellendi' : 'Action blocked') : (tr ? 'Onayınız gerekiyor' : 'Your approval is needed')}</AppText><AppText style={s.dialogSummary}>{review.item.title}</AppText><AppText style={s.dialogBody}>{reviewText(review.decision)}</AppText><AppText style={s.demo}>{tr ? 'Simülasyon · sentetik veri' : 'Simulation · synthetic data'}</AppText>{review.decision.result === 'needs_approval' && !review.completed ? <Pressable accessibilityRole="button" onPress={approve} style={s.approve}><AppText style={s.approveText}>{tr ? 'Onayla' : 'Approve'}</AppText></Pressable> : null}<Pressable accessibilityRole="button" onPress={() => setReview(null)} style={s.close}><AppText style={s.closeText}>{tr ? 'Kapat' : 'Close'}</AppText></Pressable></View></View> : null}
    </Modal>
  </DetailPage>;
}
export default ForYouScreen;

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24, gap: 12 }, card: { borderRadius: 26, padding: 20, gap: 8 }, tag: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, backgroundColor: C.white }, tagText: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 }, kind: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12, paddingHorizontal: 12, paddingVertical: 7 }, title: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 18, lineHeight: 25 }, detail: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, lineHeight: 19, color: C.muted }, actions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 2 }, primary: { minHeight: 56, minWidth: 104, paddingHorizontal: 20, borderRadius: 28, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center' }, primaryText: { color: C.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15 }, secondary: { minHeight: 48, minWidth: 108, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }, secondaryText: { color: C.night, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15 },
  empty: { minHeight: 180, borderRadius: 24, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }, emptyText: { textAlign: 'center', color: C.muted, fontSize: 14, lineHeight: 20 },
  shade: { flex: 1, backgroundColor: '#1B153077', justifyContent: 'center', padding: 24 }, dialog: { backgroundColor: C.bg, borderRadius: 28, padding: 20, gap: 12 }, dialogTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 20 }, dialogSummary: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 16, lineHeight: 22 }, dialogBody: { fontSize: 14, lineHeight: 20, color: C.muted }, demo: { color: C.muted, fontSize: 12 }, approve: { minHeight: 52, borderRadius: 26, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center' }, approveText: { color: C.white, fontFamily: 'PlusJakartaSans_600SemiBold' }, close: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, closeText: { color: C.night, fontFamily: 'PlusJakartaSans_600SemiBold' },
});
