import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useApp } from '../app-context';
import { C, go, Label, Mascot, Page, Primary, styles, TextLink } from '../components/ScreenParts';

export function WelcomeScreen() {
  const { language } = useApp();
  const tr = language === 'tr';
  return (
    <Page dark scroll={false}>
      <View style={styles.welcome}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr ? 'Uygulama dilini seç' : 'Choose app language'}
          onPress={() => go('/onboarding/language')}
          style={styles.languagePill}
        >
          <Ionicons name="globe-outline" size={15} color={C.white} />
          <Label color={C.white} size={12} weight="700">{language.toUpperCase()} · {tr ? 'EN' : 'TR'}</Label>
        </Pressable>
        <View style={styles.welcomeHero}>
          <Mascot mood="welcome" width={250} style={styles.welcomeMascot} />
          <View style={styles.welcomeCopy}>
            <Label color={C.white} size={34} weight="700" center>{tr ? 'Bana bırakın.\nBeemy halleder.' : 'Hand it off.\nBeemy gets it done.'}</Label>
            <Label color={C.soft} size={15} center>{tr ? 'İhtiyacınızı söyleyin. Planlar, harekete geçmeden önce sorar ve işi tamamlarım.' : 'Say what you need. I plan it, ask before I act and finish the job.'}</Label>
          </View>
          <View style={styles.dots} accessibilityLabel={tr ? '3 tanıtım ekranından 1.' : 'Page 1 of 3'}>
            <View style={styles.activeDot} /><View style={styles.dot} /><View style={styles.dot} />
          </View>
        </View>
        <View style={styles.welcomeActions}>
          <Primary variant="light" label={tr ? 'Başlayın' : 'Get started'} onPress={() => go('/onboarding/language')} />
          <TextLink color={C.white} label={tr ? 'Zaten hesabım var' : 'Already have an account?'} onPress={() => go('/auth/log-in')} />
        </View>
      </View>
    </Page>
  );
}

export default WelcomeScreen;
