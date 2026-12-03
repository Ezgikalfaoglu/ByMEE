import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

export type MascotMood = 'calm' | 'curious' | 'happy' | 'thinking' | 'careful' | 'welcome' | 'language' | 'signup' | 'verify' | 'login' | 'forgot' | 'permissions' | 'voice' | 'home' | 'profile';
const artwork: Record<MascotMood, number> = {
  calm: require('../../assets/figma/mascot-welcome.png'), welcome: require('../../assets/figma/mascot-welcome.png'),
  curious: require('../../assets/figma/mascot-language.png'), language: require('../../assets/figma/mascot-language.png'),
  happy: require('../../assets/figma/mascot-home.png'), home: require('../../assets/figma/mascot-home.png'),
  thinking: require('../../assets/figma/mascot-forgot.png'), forgot: require('../../assets/figma/mascot-forgot.png'),
  careful: require('../../assets/figma/mascot-permissions.png'), permissions: require('../../assets/figma/mascot-permissions.png'),
  signup: require('../../assets/figma/mascot-signup.png'), verify: require('../../assets/figma/mascot-verify.png'),
  login: require('../../assets/figma/mascot-login.png'), voice: require('../../assets/figma/mascot-voice.png'), profile: require('../../assets/figma/mascot-profile.png'),
};
const styles = StyleSheet.create({ frame: { position: 'relative' }, emotionOverlay: { opacity: 0.42 } });

/** Reusable Beemy component with Figma pose artwork for each screen/state. */
export function Mascot({ mood = 'calm', size = 112, label, style, duyguRengi = false, emotionColor = '#FF6B5B' }: { mood?: MascotMood; size?: number; label?: string; style?: StyleProp<ViewStyle>; duyguRengi?: boolean; emotionColor?: string }) {
  return <View accessible accessibilityRole="image" accessibilityLabel={label ?? `Beemy, ${mood} mood`} style={[styles.frame, { width: size, height: size * 0.875 }, style]}><Image source={artwork[mood]} resizeMode="contain" style={StyleSheet.absoluteFill} />{duyguRengi ? <Image source={artwork[mood]} resizeMode="contain" tintColor={emotionColor} style={[StyleSheet.absoluteFill, styles.emotionOverlay]} /> : null}</View>;
}
