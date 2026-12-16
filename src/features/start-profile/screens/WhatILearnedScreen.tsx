import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText, useToast } from '@/components';
import { useApp } from '../app-context';
import { correctLearnedItem, displayLearnedItem, forgetLearnedItem, readLearnedItems, type FactCategory, type LearnedItem } from '../data/personalization';
import { C, Primary, TextLink } from '../components/ScreenParts';
import { DetailHeader, DetailPage, detailStyles as ds, webTabKeyboardProps } from '../components/PersonalizationParts';

const tabs: FactCategory[] = ['travel', 'food', 'money'];
export function WhatILearnedScreen() {
  const { language } = useApp(); const tr = language === 'tr'; const toast = useToast();
  const [category, setCategory] = useState<FactCategory>('travel'); const [items, setItems] = useState(readLearnedItems); const [editing, setEditing] = useState<LearnedItem | null>(null); const [draft, setDraft] = useState('');
  const refresh = () => setItems(readLearnedItems());
  const save = () => {
    if (!editing) return;
    const changed = correctLearnedItem(editing.id, draft); refresh(); setEditing(null);
    toast(changed ? (tr ? 'Tercih güncellendi.' : 'Preference updated.') : (tr ? 'Tercih bulunamadı. Liste yenilendi.' : 'Preference not found. The list was refreshed.'));
  };
  const forget = (item: LearnedItem) => {
    const changed = forgetLearnedItem(item.id); refresh();
    toast(changed ? (tr ? 'Tercih unutuldu ve etkinlik kaydına eklendi.' : 'Preference forgotten and added to the activity log.') : (tr ? 'Tercih bulunamadı. Liste yenilendi.' : 'Preference not found. The list was refreshed.'));
  };
  const visible = items.filter((item) => item.category === category);
  const categoryLabels: Record<FactCategory, string> = { travel: tr ? 'Seyahat' : 'Travel', food: tr ? 'Yemek' : 'Food', money: tr ? 'Para' : 'Money' };
  return <DetailPage>
    <DetailHeader title={tr ? 'Öğrendiklerim' : 'What I learned'} heading={tr ? `Hakkınızda ${items.length} şey` : `${items.length} things about you`} note={tr ? 'İstediğiniz zaman düzeltebilirsiniz.' : 'Correct me anytime.'} mascot="learned" mascotLabel={tr ? 'Beemy hatırlıyor' : 'Beemy remembering'} mascotTop={92} flexibleHeading flexibleNote />
    <View style={s.content}>
      <View style={s.tabs} accessibilityRole="tablist" accessibilityLabel={tr ? 'Tercih kategorileri' : 'Preference categories'}>{tabs.map((key) => <Pressable key={key} accessibilityRole="tab" {...webTabKeyboardProps} aria-selected={key === category} accessibilityState={{ selected: key === category }} onPress={() => setCategory(key)} style={[s.tab, key === category && s.activeTab]}><AppText style={[s.tabText, key === category && s.activeTabText]}>{categoryLabels[key]}</AppText></Pressable>)}</View>
      {visible.length ? visible.map((item) => { const shown = displayLearnedItem(item, tr); return <View key={item.id} style={s.factCard}>
        <View style={s.factHeading}><AppText accessibilityRole="header" style={s.factTitle}>{shown.text}</AppText><View style={s.confidence}><AppText style={s.confidenceText}>{item.confidence}% {tr ? 'eminim' : 'sure'}</AppText></View></View>
        <AppText style={s.source}>{tr ? `Kaynak: ${shown.source}` : item.source}</AppText>
        <View style={s.actions}><Pressable accessibilityRole="button" accessibilityLabel={tr ? `${shown.text} tercihini düzelt` : `Correct ${item.text}`} onPress={() => { setEditing(item); setDraft(shown.text); }} style={({ pressed }) => [s.correct, pressed && ds.pressed]}><AppText style={s.correctText}>{tr ? 'Düzelt' : 'Correct it'}</AppText></Pressable><Pressable accessibilityRole="button" accessibilityLabel={tr ? `${shown.text} tercihini unut` : `Forget ${item.text}`} onPress={() => forget(item)} style={({ pressed }) => [s.forget, pressed && ds.pressed]}><AppText style={s.forgetText}>{tr ? 'Unut' : 'Forget'}</AppText></Pressable></View>
      </View>; }) : <View style={s.empty}><Ionicons name="sparkles-outline" size={24} color={C.muted} /><AppText>{tr ? 'Bu kategoride öğrenilmiş tercih yok.' : 'No learned preferences in this category.'}</AppText></View>}
    </View>
    <Modal visible={Boolean(editing)} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
      <View style={s.modalShade}><View style={s.modal}>
        <AppText accessibilityRole="header" style={s.modalTitle}>{tr ? 'Tercihi düzelt' : 'Correct this preference'}</AppText>
        <AppText style={s.modalHint}>{tr ? 'Metinle düzeltin. Bu sürümde sesle düzeltme kullanılamıyor.' : 'Edit it by text. Voice correction is not enabled in this build.'}</AppText>
        <TextInput accessibilityLabel={tr ? 'Düzeltilmiş tercih' : 'Corrected preference'} value={draft} onChangeText={setDraft} style={s.input} returnKeyType="done" />
        <Primary label={tr ? 'Kaydet' : 'Save correction'} onPress={save} disabled={!draft.trim()} />
        <TextLink label={tr ? 'Vazgeç' : 'Cancel'} onPress={() => setEditing(null)} />
      </View></View>
    </Modal>
  </DetailPage>;
}
export default WhatILearnedScreen;

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24, gap: 12 },
  tabs: { backgroundColor: C.white, borderRadius: 22, padding: 4, flexDirection: 'row', gap: 4 },
  tab: { flex: 1, minHeight: 40, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  activeTab: { backgroundColor: C.night }, tabText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 13, color: C.muted }, activeTabText: { color: C.white },
  factCard: { borderRadius: 28, padding: 18, backgroundColor: C.white, gap: 5 }, factHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, factTitle: { flex: 1, flexShrink: 1, fontFamily: 'PlusJakartaSans_700Bold', fontSize: 16, lineHeight: 22 },
  confidence: { backgroundColor: '#E4F6EF', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 }, confidenceText: { color: '#066641', fontSize: 12, fontFamily: 'PlusJakartaSans_600SemiBold' }, source: { color: C.muted, fontSize: 12, lineHeight: 17 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 2 }, correct: { height: 56, minWidth: 122, borderRadius: 28, backgroundColor: C.lavender, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 }, correctText: { color: C.night, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15 }, forget: { minHeight: 44, minWidth: 72, justifyContent: 'center', alignItems: 'center' }, forgetText: { color: C.night, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15 },
  empty: { minHeight: 140, borderRadius: 24, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  modalShade: { flex: 1, backgroundColor: '#1B153077', justifyContent: 'center', padding: 24 }, modal: { backgroundColor: C.bg, borderRadius: 28, padding: 20, gap: 14 }, modalTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 20 }, modalHint: { color: C.muted, fontSize: 14, lineHeight: 20 }, input: { minHeight: 52, borderRadius: 16, backgroundColor: C.white, paddingHorizontal: 14, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 15, color: C.ink },
});
