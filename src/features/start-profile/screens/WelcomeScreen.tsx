import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { StateView, useToast } from '@/components';
import { useApp } from '../app-context';
import { authService } from '../auth/auth-service';
import { emailIsValid, validateCode, validateCredentials, validateSignUp, type FormErrors } from '../auth/validation';
import { getVoiceAvailability } from '../voice/voice-service';
import { BackTitle, C, Chip, Field, go, Label, Mascot, Page, Primary, Social, styles, TextLink, translateErrors, type AuthKind } from '../components/ScreenParts';

export function WelcomeScreen() {
  const { language, setLanguage } = useApp();
  const tr = language === 'tr';
  return <Page><View style={styles.welcome}><Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Uygulama dilini değiştir' : 'Change app language'} onPress={() => setLanguage(tr ? 'en' : 'tr')} style={styles.languagePill}><Ionicons name="globe-outline" size={15} color={C.white} /><Label color={C.white} size={12} weight="700">{language.toUpperCase()} · {tr ? 'EN' : 'TR'}</Label></Pressable><Mascot mood="welcome" width={250} style={styles.welcomeMascot} /><View style={styles.welcomeCopy}><Label color={C.white} size={34} weight="700" center>{tr ? 'Bana bırakın.\nBeemy halleder.' : 'Hand it off.\nBeemy gets it done.'}</Label><Label color={C.soft} size={15} center>{tr ? 'İhtiyacınızı söyleyin. Planlar, harekete geçmeden önce sorar ve işi tamamlarım.' : 'Say what you need. I plan it, ask before I act and finish the job.'}</Label></View><View style={styles.dots}><View style={styles.activeDot} /><View style={styles.dot} /><View style={styles.dot} /></View><View style={styles.welcomeActions}><Primary label={tr ? 'Başlayın' : 'Get started'} onPress={() => go('/onboarding/language')} /><TextLink label={tr ? 'Zaten hesabım var' : 'I already have an account'} onPress={() => go('/auth/log-in')} /></View></View></Page>;
}

export default WelcomeScreen;
