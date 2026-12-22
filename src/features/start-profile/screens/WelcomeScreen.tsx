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
  // 22 Dec (Ezgi, Hakan Hoca): Beemy does the job and shows it; it does not ask first. You can edit or undo.
  const slides = tr ? [
    ['Bana bırak.\nBeemy halleder.', 'Ne istediğini söyle; işi yapıp sana göstereyim.'],
    ['Sonuç hemen gelir.', 'Soru sormam, yaptığımı gösteririm.'],
    ['İstersen düzenle.', 'Beğenmezsen tek dokunuşla değiştir ya da geri al.'],
  ] : [
    ['Hand it off.\nBeemy gets it done.', 'Say what you need; I do it and show you.'],
    ['The result comes first.', 'No questions. I show you what I did.'],
    ['Edit it if you like.', 'Not right? Change it or undo it with one tap.'],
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
