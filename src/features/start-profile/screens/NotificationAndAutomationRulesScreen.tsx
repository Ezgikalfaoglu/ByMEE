import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { AppText, StateView, useToast } from '@/components';
import { useApp } from '../app-context';
import { addRule, displayRule, readRules, setRuleEnabled, type RuleItem } from '../data/personalization';
import { C, Primary } from '../components/ScreenParts';
import { DetailHeader, DetailPage, detailStyles as ds } from '../components/PersonalizationParts';

export function NotificationAndAutomationRulesScreen() {
  const { language } = useApp(); const tr = language === 'tr'; const toast = useToast();
  const [rules, setRules] = useState(readRules); const [modalOpen, setModalOpen] = useState(false); const [condition, setCondition] = useState('');
  const update = () => setRules(readRules());
  const toggle = (rule: RuleItem, enabled: boolean) => {
    const changed = setRuleEnabled(rule.id, enabled); update();
    if (!changed) toast(tr ? 'Kural bulunamadı. Liste yenilendi.' : 'Rule not found. The list was refreshed.');
  };
  const saveRule = () => {
    if (!condition.trim()) return;
    addRule(condition.trim(), tr ? 'Önce bana sor' : 'Ask me first'); setCondition(''); setModalOpen(false); update();
    toast(tr ? 'Kural bu prototip için kaydedildi. Harcama limitleri yine geçerli.' : 'Rule saved for this prototype. Spending permissions still apply.');
  };
  const addByVoice = () => toast(tr ? 'Ses kaydı bu prototipte kullanılamıyor. Yeni kuralı yazarak ekleyebilirsiniz.' : 'Voice input is unavailable in this prototype. You can add a rule by typing.');
  return <DetailPage scroll={false}>
    <DetailHeader title={tr ? 'Kurallar' : 'Rules'} heading={tr ? `${rules.length} kural` : `${rules.length} rules running`} note={tr ? 'Kuralı söyleyin, sizin için ayarlayayım.' : "Say a rule out loud, I'll set it up."} noteTop={166} tint="#FFF1DB" mascot="rules" mascotLabel={tr ? 'Beemy düşünüyor' : 'Beemy thinking'} mascotTop={92} />
    <ScrollView style={s.ruleScroll} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled">
      {rules.length === 0 ? <StateView state="empty" message={tr ? 'Henüz kural yok. Yeni kural ekleyebilirsiniz.' : 'No rules yet. You can add a new rule.'} /> : null}
      {rules.map((rule) => { const shown = displayRule(rule, tr); return <View key={rule.id} style={s.ruleCard}>
        <View style={s.ruleCopy}><AppText accessibilityRole="header" style={s.condition}>{shown.condition}</AppText><AppText style={s.action}>→ {shown.urgentOnly ? (tr ? 'Yalnızca acil onaylar ulaşır' : 'Only urgent approvals get through') : shown.action}</AppText></View>
        <Switch value={rule.enabled} onValueChange={(value) => toggle(rule, value)} accessibilityLabel={`${tr ? 'Kuralı etkinleştir' : 'Enable rule'}: ${shown.condition}`} accessibilityHint={rule.urgentOnly ? (tr ? 'Sessiz saatlerde acil onaylar dışında bildirim gelmez.' : 'Only urgent approvals pass during quiet hours.') : undefined} trackColor={{ false: '#817C95', true: C.night }} thumbColor={C.white} />
      </View>; })}
      <AppText style={s.safetyNote}>{tr ? 'Ödeme ve harcama işlemleri her zaman izin ve onay limitlerine uyar.' : 'Payment and spending actions always follow your permission and approval limits.'}</AppText>
    </ScrollView>
    <View style={s.footer}><Pressable accessibilityRole="button" onPress={() => setModalOpen(true)} style={s.newRule}><AppText style={s.newRuleText}>{tr ? 'Yeni kural' : 'New rule'}</AppText></Pressable><Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Sesle yeni kural ekle' : 'Add a rule by voice'} onPress={addByVoice} style={s.mic}><Ionicons name="mic-outline" size={22} color={C.white} /></Pressable></View>
    <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
      <View style={s.shade}><View style={s.dialog}><AppText accessibilityRole="header" style={s.dialogTitle}>{tr ? 'Yeni kural' : 'New rule'}</AppText><AppText style={s.dialogHint}>{tr ? 'Ne zaman uygulanacağını yazın.' : 'Describe when this rule should apply.'}</AppText><TextInput accessibilityLabel={tr ? 'Kural koşulu' : 'Rule condition'} value={condition} onChangeText={setCondition} placeholder={tr ? 'Örn. Uçak bileti ucuzlarsa haber ver' : 'e.g. Tell me when a flight gets cheaper'} placeholderTextColor={C.muted} style={s.input} multiline /><AppText style={s.limitNote}>{tr ? 'Yeni kural eklemek harcama izinlerini değiştirmez.' : 'A new rule does not change your spending permissions.'}</AppText><Primary label={tr ? 'Kaydet' : 'Save rule'} onPress={saveRule} disabled={!condition.trim()} /><Pressable accessibilityRole="button" onPress={() => setModalOpen(false)} style={s.cancel}><AppText style={s.cancelText}>{tr ? 'İptal' : 'Cancel'}</AppText></Pressable></View></View>
    </Modal>
  </DetailPage>;
}
export default NotificationAndAutomationRulesScreen;

const s = StyleSheet.create({
  ruleScroll: { flex: 1 }, list: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 12, gap: 10 }, ruleCard: { minHeight: 70, borderRadius: 22, backgroundColor: C.white, paddingHorizontal: 18, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }, ruleCopy: { flex: 1, gap: 3 }, condition: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14, lineHeight: 20 }, action: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, lineHeight: 17, color: C.muted }, safetyNote: { fontSize: 12, lineHeight: 17, color: C.muted, paddingHorizontal: 4, paddingTop: 2 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 }, newRule: { flex: 1, height: 56, backgroundColor: C.lavender, borderRadius: 28, alignItems: 'center', justifyContent: 'center' }, newRuleText: { color: C.night, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15 }, mic: { height: 56, width: 56, backgroundColor: '#7C5CFA', borderRadius: 28, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  shade: { flex: 1, backgroundColor: '#1B153077', justifyContent: 'center', padding: 24 }, dialog: { backgroundColor: C.bg, borderRadius: 28, padding: 20, gap: 12 }, dialogTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 20 }, dialogHint: { fontSize: 14, lineHeight: 20, color: C.muted }, input: { minHeight: 88, borderRadius: 16, backgroundColor: C.white, padding: 14, textAlignVertical: 'top', color: C.ink, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 15 }, limitNote: { fontSize: 12, lineHeight: 17, color: C.muted }, cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, cancelText: { color: C.night, fontFamily: 'PlusJakartaSans_600SemiBold' },
});
