import { isDemo } from '@/edition';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, confirm, StateView, useToast } from '@/components';
import { useApp } from '../app-context';
import { displaySourceItem, readSourceItems, setSourceConnection, type SourceItem } from '../data/personalization';
import { C } from '../components/ScreenParts';
import { DetailHeader, DetailPage, detailStyles as ds } from '../components/PersonalizationParts';
import { LiveGoogleCard } from '../components/LiveGoogleCard';

export function ConnectedSourcesScreen() {
  const { language } = useApp(); const tr = language === 'tr'; const toast = useToast();
  const [sources, setSources] = useState(readSourceItems); const [connecting, setConnecting] = useState<SourceItem | null>(null);
  const connected = sources.filter((source) => source.connected).length;
  const update = () => setSources(readSourceItems());
  const disconnect = async (source: SourceItem) => {
    const yes = await confirm({ title: tr ? `${source.name} bağlantısı kesilsin mi?` : `Disconnect ${source.name}?`, message: tr ? 'Kaynak kopyaları 24 saat içinde silinir.' : 'Copies of this source will be deleted within 24 hours.', confirmLabel: tr ? 'Bağlantıyı kes' : 'Disconnect', cancelLabel: tr ? 'İptal' : 'Cancel', destructive: true });
    if (yes) {
      const changed = setSourceConnection(source.id, false); update();
      toast(changed ? (tr ? 'Bağlantı kesildi. Kopyalar 24 saat içinde silinir.' : 'Disconnected. Copies will be deleted within 24 hours.')
        : (tr ? 'Kaynak bulunamadı. Liste yenilendi.' : 'Source not found. The list was refreshed.'));
    }
  };
  const connect = (source: SourceItem) => setConnecting(source);
  return <DetailPage>
    <DetailHeader title={tr ? 'Bağlı kaynaklar' : 'Connected sources'} heading={!isDemo ? (tr ? 'Google hesabın' : 'Your Google account') : tr ? `${connected} bağlı` : `${connected} connected`} note={tr ? 'Yalnızca izin verdiğiniz verileri okurum.' : 'I only read what you allow.'} noteTop={166} tint="#E6F0FD" mascot="sources" mascotLabel={tr ? 'Beemy kaynakları araştırıyor' : 'Beemy researching sources'} mascotTop={100} />
    <View style={s.content}>
      <LiveGoogleCard tr={tr} />
      {!isDemo ? null : sources.length === 0 ? <StateView state="empty" message={tr ? 'Henüz kaynak yok.' : 'No sources available yet.'} /> : <View style={s.listCard}>{sources.map((source, index) => { const shown = displaySourceItem(source, tr); return <View key={source.id}>
        <View style={s.sourceRow}>
          <View style={ds.icon}><Ionicons name={source.icon as never} size={18} color={C.night} /></View>
          <View style={s.copy}><AppText accessibilityRole="header" style={s.name}>{shown.name}</AppText><AppText style={s.description}>{shown.detail}</AppText></View>
          {source.connected ? <Pressable accessibilityRole="button" accessibilityLabel={tr ? `${shown.name} bağlantısını kes` : `Disconnect ${source.name}`} onPress={() => void disconnect(source)} style={s.connected}><AppText style={s.connectedText}>{tr ? 'Bağlı' : 'Connected'}</AppText></Pressable> : <Pressable accessibilityRole="button" accessibilityLabel={tr ? `${shown.name} kaynağını bağla` : `Connect ${source.name}`} onPress={() => connect(source)} style={s.connect}><AppText style={s.connectText}>{tr ? 'Bağlan' : 'Connect'}</AppText></Pressable>}
        </View>{index < sources.length - 1 ? <View style={ds.divider} /> : null}
      </View>; })}</View>}
      <View style={s.privacy}><Ionicons name="lock-closed-outline" size={18} color={C.night} /><AppText style={s.privacyText}>{tr ? 'İstediğiniz zaman bağlantıyı kesebilirsiniz. Kopyaları 24 saat içinde silerim.' : 'Disconnect anytime. I delete copies within 24 hours.'}</AppText></View>
      {isDemo ? <AppText style={s.demoNote}>{tr ? 'Listedeki bağlantılar örnek veridir. Gerçek hesap yalnızca üstteki canlı Google kartıdır.' : 'The connections in the list are sample data. The only real account is the live Google card above.'}</AppText> : null}
    </View>
    {connecting ? <View style={s.dialogShade}><View style={s.dialog}>
      <AppText accessibilityRole="header" style={s.dialogTitle}>{tr ? `${connecting.name} bağlantısı` : `Connect ${connecting.name}`}</AppText>
      <AppText style={s.dialogBody}>{tr ? 'Bu prototipte oturum açma yalnızca örneklenebilir. Gerçek hesap bağlama servisi yapılandırılmadı; bağlantı kurulmadı.' : 'Sign-in can only be previewed in this prototype. Real account linking is not configured, so nothing was connected.'}</AppText>
      <Pressable accessibilityRole="button" onPress={() => setConnecting(null)} style={s.dialogButton}><AppText style={s.connectText}>{tr ? 'Anladım' : 'Got it'}</AppText></Pressable>
    </View></View> : null}
  </DetailPage>;
}
export default ConnectedSourcesScreen;

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24, gap: 12 }, listCard: { backgroundColor: C.white, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 2 },
  sourceRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12 }, copy: { flex: 1, minWidth: 0, gap: 2 }, name: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15, lineHeight: 20 }, description: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, lineHeight: 17, color: C.muted },
  connected: { borderRadius: 16, backgroundColor: '#E4F6EF', paddingHorizontal: 10, paddingVertical: 5 }, connectedText: { color: '#066641', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 }, connect: { minHeight: 44, minWidth: 68, borderRadius: 20, backgroundColor: C.night, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' }, connectText: { color: C.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  privacy: { minHeight: 64, flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: C.lavender, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 12 }, privacyText: { flex: 1, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13, lineHeight: 19 }, demoNote: { color: C.muted, fontSize: 12, lineHeight: 17 },
  dialogShade: { ...StyleSheet.absoluteFill, backgroundColor: '#1B153077', justifyContent: 'center', padding: 24 }, dialog: { backgroundColor: C.bg, borderRadius: 28, padding: 20, gap: 14 }, dialogTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 20 }, dialogBody: { fontSize: 14, lineHeight: 20, color: C.muted }, dialogButton: { minHeight: 48, borderRadius: 24, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center' },
});
