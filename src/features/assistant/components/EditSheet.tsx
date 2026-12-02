import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Button, TextField } from '@/components';
import { colors, spacing } from '@/theme';

export type EditSheetProps = {
  visible: boolean;
  /** Field label, e.g. "Budget". */
  label: string;
  value: string;
  hint?: string;
  keyboardType?: 'default' | 'numeric';
  saveLabel: string;
  cancelLabel: string;
  onSave: (value: string) => void;
  onCancel: () => void;
};

/**
 * Bottom sheet with one text field (design rules: slides up over a dimmed
 * screen, drag handle, tapping the dim or Cancel closes it). Used by 21 to
 * edit a summary row; the date, stepper and chip editors are nice-to-haves.
 */
export function EditSheet({ visible, label, value, hint, keyboardType = 'default', saveLabel, cancelLabel, onSave, onCancel }: EditSheetProps) {
  const [text, setText] = useState(value);
  useEffect(() => {
    if (visible) setText(value);
  }, [visible, value]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={styles.dim} onPress={onCancel} accessibilityLabel={cancelLabel} accessibilityRole="button" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetWrap}>
        <View style={styles.sheet} testID="edit-sheet">
          <View style={styles.handle} />
          <TextField label={label} value={text} onChangeText={setText} hint={hint} keyboardType={keyboardType} autoFocus />
          <Button label={saveLabel} onPress={() => onSave(text.trim())} style={styles.save} />
          <Button label={cancelLabel} variant="text" onPress={onCancel} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(27,21,48,0.45)' },
  sheetWrap: { justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.line, marginBottom: spacing.xs },
  save: { backgroundColor: colors.nightSoft, borderRadius: 28, minHeight: 56 },
});
