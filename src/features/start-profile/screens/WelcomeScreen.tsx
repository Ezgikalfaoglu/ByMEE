import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../app-context';
import { C, go, Label, Mascot, Page, Primary, styles, TextLink } from '../components/ScreenParts';
import WelcomeGestureSurface from '../components/WelcomeGestureSurface';

/** Only horizontal gestures change slides. Vertical gestures remain available to the page. */
export function welcomeSlideForGesture(index: number, dx: number, dy: number) {
  if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy) * 1.5) return index;
  return Math.max(0, Math.min(2, index + (dx < 0 ? 1 : -1)));
}

export function WelcomeScreen() {
  const { language } = useApp();
  const tr = language === 'tr';
  const [slide, setSlide] = useState(0);
  const slides = tr ? [
    ['Bana bırakın.\nBeemy halleder.', 'İhtiyacınızı söyleyin. Planlar, harekete geçmeden önce sorar ve işi tamamlarım.'],
    ['Önce planlarım.', 'İhtiyacınızı söyleyin. Sizin için bir plan hazırlayayım.'],
    ['Önce size sorarım.', 'Harekete geçmeden önce onayınızı alır, işi tamamlarım.'],
  ] : [
    ['Hand it off.\nBeemy gets it done.', 'Say what you need. I plan it, ask before I act and finish the job.'],
    ['I plan it.', 'Say what you need. I will make a plan for you.'],
    ['I ask before I act.', 'I ask for your approval before acting and finish the job.'],
  ];
  return (
    <Page dark safeTop>
      <WelcomeGestureSurface style={styles.welcome} onSwipe={(dx, dy) => setSlide(current => welcomeSlideForGesture(current, dx, dy))}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Uygulama dilini seç' : 'Choose app language'} onPress={() => go('/onboarding/language')} style={styles.languagePill}>
          <Ionicons name="globe-outline" size={15} color={C.white} />
          <Label color={C.white} size={12} weight="700">{language.toUpperCase()} · {tr ? 'EN' : 'TR'}</Label>
        </Pressable>
        <View style={styles.welcomeHero}>
          <Mascot mood="welcome" width={250} style={styles.welcomeMascot} />
          <View style={styles.welcomeCopy}>
            <Label color={C.white} size={34} weight="700" center>{slides[slide][0]}</Label>
            <Label color={C.soft} size={15} center>{slides[slide][1]}</Label>
          </View>
          <View style={styles.dots}>
            {[0, 1, 2].map(index => <Pressable key={index} accessibilityRole="button"
              accessibilityLabel={tr ? `${index + 1} / 3 tanıtım sayfası` : `Intro page ${index + 1} of 3`}
              aria-pressed={slide === index}
              accessibilityState={{ selected: slide === index }} onPress={() => setSlide(index)}
              hitSlop={6} style={index === slide ? styles.activeDot : styles.dot} />)}
          </View>
        </View>
        <View style={styles.welcomeActions}>
          <Primary variant="light" label={tr ? 'Başlayın' : 'Get started'} onPress={() => go('/onboarding/language')} />
          <TextLink color={C.white} label={tr ? 'Zaten hesabım var' : 'I already have an account'} onPress={() => go('/auth/log-in')} />
        </View>
      </WelcomeGestureSurface>
    </Page>
  );
}

export default WelcomeScreen;
