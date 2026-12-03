import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts, spacing } from '@/theme';

export type ChatBubbleProps = {
  from: 'you' | 'beemy';
  text: string;
  senderLabel: string;
  /** Red line under the bubble, e.g. "Not sent. Tap to retry." Tapping retries. */
  errorText?: string;
  onRetry?: () => void;
  /** Small muted line under the bubble, e.g. queued while offline. */
  note?: string;
};

/** User bubbles on the right (indigo), Beemy bubbles on the left (white). Reads sender + text. */
export function ChatBubble({ from, text, senderLabel, errorText, onRetry, note }: ChatBubbleProps) {
  const mine = from === 'you';
  const bubble = (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
      <AppText color={mine ? colors.surface : colors.ink} style={styles.text}>
        {text}
      </AppText>
    </View>
  );
  return (
    <View style={[styles.row, mine ? styles.rowMine : styles.rowTheirs]} accessible accessibilityLabel={`${senderLabel}: ${text}`}>
      {errorText && onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel={errorText} style={styles.column}>
          {bubble}
          <AppText color={colors.danger} style={styles.under}>
            {errorText}
          </AppText>
        </Pressable>
      ) : (
        <View style={styles.column}>
          {bubble}
          {note ? (
            <AppText muted style={styles.under}>
              {note}
            </AppText>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', width: '100%' },
  rowMine: { justifyContent: 'flex-end' },
  rowTheirs: { justifyContent: 'flex-start' },
  column: { maxWidth: 288, gap: spacing.xs },
  bubble: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: 20 },
  mine: { backgroundColor: colors.nightSoft, borderTopRightRadius: 6, alignSelf: 'flex-end' },
  theirs: { backgroundColor: colors.surface, borderTopLeftRadius: 6, alignSelf: 'flex-start' },
  text: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21 },
  under: { fontSize: 12, lineHeight: 16, paddingHorizontal: spacing.xs },
});
