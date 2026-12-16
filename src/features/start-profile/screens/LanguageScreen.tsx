import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { StateView, useToast } from '@/components';
import { useApp } from '../app-context';
import { useLanguagePreference } from '../lib/useLanguagePreference';
import { authService } from '../auth/auth-service';
import { emailIsValid, validateCode, validateCredentials, validateSignUp, type FormErrors } from '../auth/validation';
import { getVoiceAvailability } from '../voice/voice-service';
import { BackTitle, C, Chip, Field, go, Label, Mascot, Page, Primary, Social, styles, TextLink, translateErrors, type AuthKind } from '../components/ScreenParts';

export function LanguageScreen() {
  const { language } = useApp();
  const { changeLanguage, failed, retry } = useLanguagePreference();
  const tr = language === 'tr';
  return <Page><View style={styles.langHero}><Label color={C.muted} size={14}>{tr ? 'Adım 1 / 4' : 'Step 1 of 4'}</Label><Label size={30} weight="700" style={{ maxWidth: 200 }}>{tr ? 'Hangi dilde konuşayım?' : 'Which language should I speak?'}</Label><Mascot mood="language" width={150} style={styles.langMascot} /></View><View style={styles.formArea}><Pressable accessibilityRole="button" accessibilityLabel="English" aria-pressed={language === 'en'} accessibilityState={{ selected: language === 'en' }} onPress={() => void changeLanguage('en')} style={[styles.languageOption, language === 'en' && styles.selectedLanguage]}><View style={styles.langBadge}><Label color={language === 'en' ? C.white : C.ink} size={17} weight="700">EN</Label></View><View style={styles.flexOne}><Label weight="700" color={language === 'en' ? C.white : C.ink}>English</Label><Label color={language === 'en' ? '#D9D5FF' : C.muted} size={12}>{tr ? 'Varsayılan uygulama dili' : 'Default app language'}</Label></View><Ionicons name={language === 'en' ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={language === 'en' ? C.white : C.muted} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Türkçe" aria-pressed={language === 'tr'} accessibilityState={{ selected: language === 'tr' }} onPress={() => void changeLanguage('tr')} style={[styles.languageOption, language === 'tr' && styles.selectedLanguage]}><View style={styles.langBadge}><Label color={language === 'tr' ? C.white : C.ink} size={17} weight="700">TR</Label></View><View style={styles.flexOne}><Label weight="700" color={language === 'tr' ? C.white : C.ink}>Türkçe</Label><Label color={language === 'tr' ? '#D9D5FF' : C.muted} size={12}>{tr ? 'Tam Türkçe destek' : 'Full Turkish support'}</Label></View><Ionicons name={language === 'tr' ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={language === 'tr' ? C.white : C.muted} /></Pressable><View style={styles.infoCard}><Ionicons name="mic-outline" size={20} color={C.primary} /><Label size={13} style={styles.flexOne}>{tr ? 'Dilleri karıştırsanız bile her iki dildeki sesli isteklerinizi anlarım.' : 'I understand voice in both languages, even when you mix them.'}</Label></View><Label center color={C.muted} size={12}>{tr ? 'Ayarlar bölümünden dilediğiniz zaman değiştirebilirsiniz.' : 'You can switch anytime in Settings.'}</Label>{failed ? <StateView state="error" message={tr ? 'Dil tercihi bu cihaza kaydedilemedi.' : 'The language preference could not be saved on this device.'} actionLabel={tr ? 'Tekrar dene' : 'Try again'} onAction={() => void retry()} /> : null}<View style={styles.flexOne} /><Primary disabled={Boolean(failed)} label={tr ? 'Devam' : 'Continue'} onPress={() => go('/auth/sign-up')} /></View></Page>;
}

export default LanguageScreen;
