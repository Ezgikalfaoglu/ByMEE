import { Image, type ImageStyle, type StyleProp } from 'react-native';

export type StartProfileMascotMood = 'welcome' | 'language' | 'signup' | 'verify' | 'login' | 'forgot' | 'permissions' | 'voice' | 'home' | 'profile';

const artwork: Record<StartProfileMascotMood, number> = {
  welcome: require('../assets/mascot-welcome.png'),
  language: require('../assets/mascot-language.png'),
  signup: require('../assets/mascot-signup.png'),
  verify: require('../assets/mascot-verify.png'),
  login: require('../assets/mascot-login.png'),
  forgot: require('../assets/mascot-forgot.png'),
  permissions: require('../assets/mascot-permissions.png'),
  voice: require('../assets/mascot-voice.png'),
  home: require('../assets/mascot-home.png'),
  profile: require('../assets/mascot-profile.png'),
};

/** Screen-local artwork while the shared BM-010 component awaits team approval. */
export function BeemyIllustration({ mood, width, style, label }: { mood: StartProfileMascotMood; width: number; style?: StyleProp<ImageStyle>; label?: string }) {
  return <Image source={artwork[mood]} resizeMode="contain" accessible={Boolean(label)} accessibilityLabel={label} style={[{ width, height: width * 0.875 }, style]} />;
}
