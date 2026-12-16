import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { StateView, useToast } from '@/components';
import { useApp } from '../app-context';
import { markSetupCompleted } from '@/storage/settings';
import { authService } from '../auth/auth-service';
import { emailIsValid, validateCode, validateCredentials, validateSignUp, type FormErrors } from '../auth/validation';
import { getVoiceAvailability } from '../voice/voice-service';
import { BackTitle, C, Chip, Field, go, Label, Mascot, Page, Primary, Social, styles, TextLink, translateErrors, type AuthKind } from '../components/ScreenParts';

export function VoiceIntroductionScreen() {
  const { language, priorities, setPriorities } = useApp(); const tr = language === 'tr'; const voice = getVoiceAvailability(); const [recording, setRecording] = useState(false); const [failedSave, setFailedSave] = useState<boolean | null>(null); const toast = useToast();
  const finishing = useRef(false);
  const finishOnboarding = async (saveProfile: boolean) => {
    if (finishing.current) return;
    finishing.current = true;
    try { await markSetupCompleted(); }
    catch { finishing.current = false; setFailedSave(saveProfile); return; }
    setFailedSave(null);
    if (saveProfile) toast(tr ? 'Bu oturum için kaydedildi.' : 'Saved for this session.');
    go('/home');
  };
  return <Page dark><View style={styles.voiceTop}><View style={styles.voiceHeaderRow}><View style={styles.stepPill}><Label color={C.white} size={12}>{tr ? 'Adım 3 / 4' : 'Step 3 of 4'}</Label></View><TextLink color={C.soft} label={tr ? 'Atla' : 'Skip'} onPress={() => void finishOnboarding(false)} /></View><Mascot mood="voice" width={190} style={styles.voiceMascot} /><Label color={C.white} size={28} weight="700" center>{tr ? 'Kendinizden bahsedin' : 'Tell me about yourself'}</Label><Label color={C.soft} size={14} center>{tr ? 'Rahatça anlatın. Düzenleyebileceğiniz tercihlere dönüştüreyim.' : "Talk freely. I'll turn it into preferences you can edit."}</Label></View><View style={styles.voiceContent}><Label color={C.soft} size={12}>{tr ? 'ÖRNEK' : 'EXAMPLE'}</Label><View style={styles.transcript}><Label color={C.white} size={17} weight="700">{tr ? '“Ankara’da öğrenciyim. Bütçeme dikkat ederim ve erken uçuşları sevmem.”' : "“I'm a student in Ankara. I travel on a budget and I hate early flights.”"}</Label></View><Label color={C.soft} size={13} weight="700">{tr ? 'Örnek tercihler' : 'Example preferences'}</Label><View style={styles.chips}><Chip label={tr ? 'Ankara’da yaşıyor' : 'Lives in Ankara'} /><Chip label={tr ? 'Ekonomik seyahat' : 'Budget travel'} /><Chip label={tr ? '08:00 öncesi uçuş yok' : 'No flights before 08:00'} /></View><Field dark label={tr ? 'Tercihleriniz' : 'Your preferences'} value={priorities} onChangeText={setPriorities} placeholder={tr ? 'Tercihlerinizi yazın' : 'Type your preferences'} multiline /><View style={styles.wave}>{[10, 18, 30, 46, 26, 58, 38, 22, 44, 58, 34, 20, 40, 28, 16].map((h, i) => <View key={i} style={{ width: 6, height: h, borderRadius: 3, backgroundColor: i % 3 === 0 ? '#3D7BFA' : C.violet }} />)}</View><Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Ses kaydı' : 'Voice recording'} accessibilityState={{ disabled: !voice.available }} disabled={!voice.available} onPress={() => setRecording(!recording)} style={[styles.micButton, !voice.available && { opacity: 0.85 }]}><Ionicons name={recording ? 'stop' : 'mic'} size={34} color={C.white} /></Pressable><Label color={C.soft} size={12} center>{voice.available ? (recording ? (tr ? 'Bitirince dokunun' : 'Tap when you’re done') : (tr ? 'Kaydı başlatmak için dokunun' : 'Tap to start')) : (tr ? 'Ses kaydı kullanılamıyor. Tercihlerinizi yazabilirsiniz.' : 'Voice recording is unavailable. Type instead.')}</Label>{failedSave !== null ? <StateView state="error" message={tr ? 'Kurulum bu cihaza kaydedilemedi.' : 'Setup could not be saved on this device.'} actionLabel={tr ? 'Tekrar dene' : 'Try again'} onAction={() => void finishOnboarding(failedSave)} /> : null}<Primary label={tr ? 'Profili kaydet' : 'Save profile'} onPress={() => void finishOnboarding(true)} /></View></Page>;
}

export default VoiceIntroductionScreen;
