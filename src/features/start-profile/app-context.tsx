import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useI18n } from '@/i18n';

export type AppLanguage = 'en' | 'tr';
export type TranslationKey = keyof typeof copy.en;
const copy = {
  en: {
    welcome: 'A little more room for what matters.', welcomeBody: 'Your personal assistant for thoughtful plans, made with you in control.', getStarted: 'Get started', chooseLanguage: 'Choose your language', continue: 'Continue', english: 'English', turkish: 'Türkçe',
    signUp: 'Create your account', name: 'Name', email: 'Email', password: 'Password', confirmPassword: 'Confirm password', createAccount: 'Create account', alreadyAccount: 'Already have an account?', logIn: 'Log in',
    verify: 'Verify your email', verifyBody: 'Enter the 6-digit code sent to your email.', code: 'Verification code', verifyCode: 'Verify code', resendCode: 'Resend code',
    forgotPassword: 'Reset your password', sendReset: 'Send reset instructions', resetSent: 'If an account exists for this email, reset instructions will be sent.',
    permissions: 'Your data, your choice', permissionsBody: 'Choose what ByMEE may use. You can change this at any time.', consent: 'I agree to use sample profile data for this demo.', sources: 'Sample data sources', emailSource: 'Email preferences', calendarSource: 'Calendar preferences', financeSource: 'Spending sample', saveChoices: 'Save choices',
    aboutYou: 'Tell me what matters to you', aboutBody: 'Share a little about your priorities. You can type or use voice when available.', yourPriorities: 'Your priorities', startRecording: 'Start voice input', stopRecording: 'Stop voice input', voiceUnavailable: 'Voice input is unavailable on this device. You can type instead.', saveProfile: 'Save profile',
    home: 'Your day, thoughtfully planned', homeBody: 'A calm place to see what matters next.', sampleData: 'Sample data', today: 'Today', profile: 'Profile', preferences: 'Preferences', connectedSources: 'Connected sources', permissionStatus: 'Privacy choices', editProfile: 'Edit profile', signOut: 'Sign out', empty: 'Nothing here yet.',
    serviceUnavailable: 'This service is not configured yet. Your information was not submitted.', tryAgain: 'Try again', back: 'Back', passwordHint: 'At least 8 characters', displayName: 'Elif', city: 'Çankaya, Ankara', savedForSession: 'Saved for this session.',
  },
  tr: {
    welcome: 'Önem verdiğiniz şeylere daha çok yer açın.', welcomeBody: 'Kontrolün sizde olduğu, sizinle birlikte plan yapan kişisel asistanınız.', getStarted: 'Başlayın', chooseLanguage: 'Dil seçin', continue: 'Devam', english: 'English', turkish: 'Türkçe',
    signUp: 'Hesabınızı oluşturun', name: 'Ad', email: 'E-posta', password: 'Şifre', confirmPassword: 'Şifreyi onaylayın', createAccount: 'Hesap oluştur', alreadyAccount: 'Zaten hesabınız var mı?', logIn: 'Giriş yap',
    verify: 'E-postanızı doğrulayın', verifyBody: 'E-postanıza gönderilen 6 haneli kodu girin.', code: 'Doğrulama kodu', verifyCode: 'Kodu doğrula', resendCode: 'Kodu tekrar gönder',
    forgotPassword: 'Şifrenizi yenileyin', sendReset: 'Yenileme talimatlarını gönder', resetSent: 'Bu e-posta için hesap varsa yenileme talimatları gönderilecek.',
    permissions: 'Verileriniz, seçiminiz', permissionsBody: 'ByMEE’nin kullanabileceği verileri seçin. Bu seçimleri istediğiniz zaman değiştirebilirsiniz.', consent: 'Bu demo için örnek profil verisinin kullanılmasını kabul ediyorum.', sources: 'Örnek veri kaynakları', emailSource: 'E-posta tercihleri', calendarSource: 'Takvim tercihleri', financeSource: 'Harcama örneği', saveChoices: 'Seçimleri kaydet',
    aboutYou: 'Sizin için önemli olanları anlatın', aboutBody: 'Önceliklerinizi paylaşın. Yazabilir veya kullanılabiliyorsa sesinizi kullanabilirsiniz.', yourPriorities: 'Öncelikleriniz', startRecording: 'Sesli girişi başlat', stopRecording: 'Sesli girişi durdur', voiceUnavailable: 'Bu cihazda sesli giriş kullanılamıyor. Bunun yerine yazabilirsiniz.', saveProfile: 'Profili kaydet',
    home: 'Gününüz, özenle planlandı', homeBody: 'Sıradaki önemli şeyleri görebileceğiniz sakin bir alan.', sampleData: 'Örnek veri', today: 'Bugün', profile: 'Profil', preferences: 'Tercihler', connectedSources: 'Bağlı kaynaklar', permissionStatus: 'Gizlilik seçimleri', editProfile: 'Profili düzenle', signOut: 'Çıkış yap', empty: 'Henüz burada bir şey yok.',
    serviceUnavailable: 'Bu servis henüz yapılandırılmadı. Bilgileriniz gönderilmedi.', tryAgain: 'Tekrar dene', back: 'Geri', passwordHint: 'En az 8 karakter', displayName: 'Elif', city: 'Çankaya, Ankara', savedForSession: 'Bu oturum için kaydedildi.',
  },
} as const;

export type SourceChoices = { email: boolean; calendar: boolean; spending: boolean };
type AppContextValue = { language: AppLanguage; setLanguage: (language: AppLanguage) => void; t: (key: TranslationKey) => string; consent: boolean; setConsent: (value: boolean) => void; priorities: string; setPriorities: (value: string) => void; sourceChoices: SourceChoices; setSourceChoices: (value: SourceChoices) => void };
const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const { lang, setLanguage: setI18nLanguage } = useI18n();
  const language = lang;
  const setLanguage = (next: AppLanguage) => { void setI18nLanguage(next); };
  const [consent, setConsent] = useState(false);
  const [priorities, setPriorities] = useState('');
  const [sourceChoices, setSourceChoices] = useState<SourceChoices>({ email: true, calendar: true, spending: false });
  const value = useMemo(() => ({ language, setLanguage, t: (key: TranslationKey) => copy[language][key], consent, setConsent, priorities, setPriorities, sourceChoices, setSourceChoices }), [language, consent, priorities, sourceChoices]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}
