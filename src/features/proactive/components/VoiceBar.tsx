import { giveJob } from '../data/giveJob';
import { Ionicons } from '@expo/vector-icons';
import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '@/features/start-profile/app-context';
import { sendMessage } from '@/features/assistant/data/chat.mock';
import { fonts } from '@/theme/typography';
import { setCollapsed, setFallbackUtterance, setMuted, toggleTalking, useTalk, type TalkState } from '@/voice/conversation';
import type { SpeechLanguage } from '@/voice/types';
import { lastLine, quiet, say, sayAgain, useSpokenLine, useTalking } from '../speech';
import { MINI } from './minis';
import { SIDE } from './SideStage';

/**
 * The voice bar (22 Dec, Ezgi): a bar at the top of every screen for Beemy's voice.
 * - Listen: Beemy says its last sentence again.
 * - Mute: Beemy stays quiet (its words stay on screen).
 * - Talk: the microphone stays open and you talk with Beemy at the same time. When you start,
 *   Beemy stops; when you pause it says "mm-hmm"; when you finish it answers.
 * - Pull it up (or tap the arrow) and it shrinks to a small round button at the top; tap or pull
 *   that down and the bar comes back.
 * Hidden where the screen is about voice already (18) and before sign-in.
 */

const HIDDEN = [/^\/$/, /^\/onboarding/, /^\/auth/, /^\/voice/, /^\/start/];

/** What the bar says about the voice right now, in a few words. */
export function barText(t: TalkState, talking: boolean, line: string, tr: boolean): string {
  if (t.problem === 'denied') return tr ? 'Mikrofon izni kapalı.' : 'Microphone permission is off.';
  if (t.problem === 'no_mic') return tr ? 'Mikrofon bulunamadı.' : 'No microphone found.';
  if (t.problem === 'unsupported') return tr ? 'Bu tarayıcı dinleyemiyor. Chrome ya da Edge dene.' : "This browser can't listen. Try Chrome or Edge.";
  if (t.problem === 'error') return tr ? 'Mikrofon durdu. Tekrar dene.' : 'The microphone stopped. Try again.';
  if (t.phase === 'backchannel') return tr ? 'Hı hı, dinliyorum…' : "Mm-hmm, I'm listening…";
  if (t.phase === 'hearing') return t.heard;
  if (t.phase === 'thinking') return t.said;
  if (talking) return line;
  if (t.phase === 'listening') return tr ? 'Dinliyorum. Konuşabilirsin.' : "I'm listening. Go ahead.";
  if (t.muted) return tr ? 'Sesim kapalı.' : "I'm muted.";
  return lastLine()?.text ?? (tr ? 'Bana bir şey söyle.' : 'Say something to me.');
}

/** Beemy's answer to what you said with the bar's microphone, when the screen did not take it. */
export async function answerUtterance(text: string, language: SpeechLanguage) {
  const tr = language === 'tr';
  if (/^(dur|sus|yeter|stop|be quiet|quiet)\b/i.test(text.trim())) {
    await quiet();
    return;
  }
  try {
    const { data } = await sendMessage('beemy-voice', text, language);
    const goal = data.reply.task?.goal;
    if (goal) {
      // Hakan Hoca: fewer questions. Beemy takes the job and starts.
      const id = giveJob(goal, language);
      if (id) router.push(`/task/${id}/done` as Href);
      await say(tr ? `Tamam, ${goal} işini hallettim. İstersen düzenle.` : `Done: ${goal}. Edit it if you like.`, tr);
    } else await say(data.reply.text, tr);
  } catch {
    await say(tr ? 'Şu an cevap veremedim, bir daha söyler misin?' : "I couldn't answer just now. Could you say it again?", tr);
  }
}

function Dots({ on }: { on: boolean }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return;
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [on, a]);
  return (
    <View style={st.dots}>
      {[0, 0.33, 0.66].map((d) => (
        <Animated.View key={d} style={[st.dot, { opacity: on ? a.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.3 + d * 0.5, 1 - d * 0.4, 0.3 + d * 0.5] }) : 0.35 }]} />
      ))}
    </View>
  );
}

export function VoiceBar() {
  const { language } = useApp();
  const tr = language === 'tr';
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const t = useTalk();
  const talking = useTalking();
  const line = useSpokenLine();
  const live = t.phase !== 'off';

  useEffect(() => {
    setFallbackUtterance(answerUtterance);
    return () => setFallbackUtterance(null);
  }, []);
  // 22 Dec audit: the bar opens by itself only while you talk with Beemy (it covered screen titles
  // every time Beemy spoke). While Beemy speaks the small button glows instead; one tap opens the bar.
  // An open bar goes small again a few seconds after everything is quiet.
  const auto = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (auto.current) clearTimeout(auto.current);
    if (talking || live || t.collapsed) return;
    auto.current = setTimeout(() => setCollapsed(true), 4000);
    return () => {
      if (auto.current) clearTimeout(auto.current);
    };
  }, [talking, live, t.collapsed]);
  const opened = useRef(false);
  useEffect(() => {
    if (live && !opened.current) {
      opened.current = true;
      setCollapsed(false);
    }
    if (!live) opened.current = false;
  }, [live]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 12 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderRelease: (_e, g) => {
        if (g.dy < -16) setCollapsed(true);
        if (g.dy > 16) setCollapsed(false);
      },
    }),
  ).current;

  if (HIDDEN.some((re) => re.test(path ?? ''))) return null;
  const top = insets.top + 6;
  const lang: SpeechLanguage = tr ? 'tr' : 'en';

  // 22 Dec phone test: when all is quiet the small button is not shown at all, so it never sits on a
  // screen's own buttons. It comes while Beemy speaks ("a small button while it is half way", Ezgi),
  // while you talk with Beemy, and stays while Beemy is muted so you can turn the sound back on.
  if (t.collapsed && !talking && !live && !t.muted) return null;
  if (t.collapsed) {
    return (
      <View pointerEvents="box-none" style={[st.layer, { top }]}>
        <Pressable
          {...pan.panHandlers}
          accessibilityRole="button"
          accessibilityLabel={tr ? 'Ses çubuğunu aç' : 'Open the voice bar'}
          onPress={() => setCollapsed(false)}
          style={[st.mini, talking && st.miniTalk, live && st.miniLive]}
          testID="voicebar-mini"
        >
          <Image source={MINI.violet.src} style={st.miniFace} accessibilityIgnoresInvertColors />
          {t.muted ? <View style={st.badge}><Ionicons name="volume-mute" size={10} color="#FFFFFF" /></View> : live ? <View style={[st.badge, { backgroundColor: '#E0457B' }]}><Ionicons name="mic" size={10} color="#FFFFFF" /></View> : null}
        </Pressable>
      </View>
    );
  }

  return (
    <View pointerEvents="box-none" style={[st.layer, st.center, { top, left: 12, right: 12 }]}>
      <View {...pan.panHandlers} style={st.bar} testID="voicebar">
        <Image source={MINI.violet.src} style={st.face} accessibilityIgnoresInvertColors />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={2} style={st.text} testID="voicebar-text">{barText(t, talking, line, tr)}</Text>
          {t.phase === 'hearing' || t.phase === 'listening' || t.phase === 'backchannel' || talking ? <Dots on={talking || t.phase === 'hearing'} /> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Tekrar dinle' : 'Listen again'} hitSlop={6} onPress={() => void sayAgain()} style={st.icon} testID="voicebar-listen">
          <Ionicons name="play" size={16} color={SIDE.night} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t.muted ? (tr ? 'Sesi aç' : 'Unmute') : tr ? 'Sesi kapat' : 'Mute'} accessibilityState={{ selected: t.muted }} hitSlop={6} onPress={() => setMuted(!t.muted)} style={[st.icon, t.muted && st.iconOn]} testID="voicebar-mute">
          <Ionicons name={t.muted ? 'volume-mute' : 'volume-high'} size={16} color={t.muted ? '#FFFFFF' : SIDE.night} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={live ? (tr ? 'Dinlemeyi bitir' : 'Stop listening') : tr ? 'Beemy ile konuş' : 'Talk with Beemy'} accessibilityState={{ selected: live }} hitSlop={6} onPress={() => toggleTalking(lang)} style={[st.icon, live && st.talkOn]} testID="voicebar-talk">
          <Ionicons name={live ? 'mic' : 'mic-outline'} size={16} color={live ? '#FFFFFF' : SIDE.night} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Küçült' : 'Make small'} hitSlop={6} onPress={() => setCollapsed(true)} style={st.icon} testID="voicebar-collapse">
          <Ionicons name="chevron-up" size={16} color={SIDE.sub} />
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  layer: { position: 'absolute', right: 12, zIndex: 50, alignItems: 'flex-end' },
  // The small button sits in the top right corner (in the middle it covered the cards' progress bar).
  center: { left: 0, right: 0, alignItems: 'center' },
  bar: { width: '100%', maxWidth: 460, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingLeft: 6, paddingRight: 8, borderRadius: 26, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: SIDE.line, shadowColor: '#2A2470', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  face: { width: 36, height: 36, borderRadius: 18 },
  text: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 17, color: SIDE.ink },
  dots: { flexDirection: 'row', gap: 3, marginTop: 3 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: SIDE.violet },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: SIDE.soft },
  iconOn: { backgroundColor: SIDE.night },
  talkOn: { backgroundColor: '#E0457B' },
  mini: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: SIDE.line, alignItems: 'center', justifyContent: 'center', shadowColor: '#2A2470', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 5 },
  miniTalk: { borderColor: SIDE.violet, borderWidth: 2 },
  miniLive: { borderColor: '#E0457B', borderWidth: 2 },
  miniFace: { width: 28, height: 28, borderRadius: 14 },
  badge: { position: 'absolute', right: -2, bottom: -2, width: 18, height: 18, borderRadius: 9, backgroundColor: SIDE.night, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
});
