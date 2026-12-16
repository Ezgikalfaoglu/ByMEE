/**
 * 50 · Permissions and approval rules (BM-072, Eda). Figma frame: 50 · BM-072 · Permissions and approval rules · Eda.
 * Route: /profile/permissions.
 *
 * Must have (README + v6.3 ticket):
 * - Cards Always ask over and Auto approve up to (tap → amount sheet)
 * - Rows Payments, Send emails, Calendar, Share personal data, Delete things with Ask / Auto / Never
 * - Never is red. Payments on Ask run without asking up to "Auto approve up to"; over "Always ask over"
 *   everything asks (src/execution/globalPermissions.ts, agreed with Ezgi on 16 Dec)
 * - Auto must be lower than the ask limit: "Auto limit must be lower than the ask limit." under the cards
 * - Changes are logged and apply to new actions only; "Saved." toast
 * - "Permission history" → 45 Activity log (only permission changes)
 * Loading and error states; every text comes from en.json / tr.json.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView, useToast } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import { formatMoney } from '@/utils/formatMoney';
import { getGlobal, PermissionsError, saveGlobal } from '../data/permissions.mock';
import { MODES, PERMISSION_TYPES, validate, type GlobalPermissions, type Mode, type PermissionType } from '../lib/permissions';

export type PermissionsAndApprovalRulesScreenProps = {
  onBack: () => void;
  /** "Permission history" → 45 Activity log with only the permission changes. */
  onHistory: () => void;
};

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; p: GlobalPermissions };
type Limit = 'askOver' | 'autoUpTo';

export function PermissionsAndApprovalRulesScreen({ onBack, onHistory }: PermissionsAndApprovalRulesScreenProps) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Limit | null>(null);
  const [draft, setDraft] = useState('');
  const latest = useRef(0);

  const fetchSettings = useCallback(async () => {
    const request = ++latest.current;
    setLoad({ state: 'loading' });
    try {
      const { data } = await getGlobal();
      if (request === latest.current) setLoad({ state: 'ready', p: data });
    } catch (e) {
      if (request === latest.current) setLoad({ state: 'error', message: isServiceError(e) ? e.message : t('permissions.error') });
    }
  }, [t]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const p = load.state === 'ready' ? load.p : null;

  const save = async (next: GlobalPermissions) => {
    const invalid = validate(next);
    if (invalid) {
      setError(t(`permissions.${invalid}`));
      return;
    }
    try {
      const { data } = await saveGlobal(next, lang);
      setLoad({ state: 'ready', p: data });
      setError(null);
      toast(t('permissions.saved'));
    } catch (e) {
      if (e instanceof PermissionsError) setError(t(`permissions.${e.code}`));
      else toast(t('permissions.failed'), { duration: 5000 });
    }
  };

  const setMode = (type: PermissionType, mode: Mode) => {
    if (!p || p.byType[type] === mode) return;
    save({ ...p, byType: { ...p.byType, [type]: mode } });
  };

  const openSheet = (which: Limit) => {
    if (!p) return;
    setDraft(String(p[which]));
    setEditing(which);
  };

  const saveSheet = () => {
    if (!p || !editing) return;
    const amount = Number(draft.replace(/[^\d]/g, ''));
    setEditing(null);
    if (!draft.trim() || !Number.isFinite(amount)) {
      setError(t('permissions.badAmount'));
      return;
    }
    if (amount === p[editing]) return;
    save({ ...p, [editing]: amount });
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 96 }]}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t('permissions.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.onPrimary} />
            </Pressable>
            <AppText style={styles.headerLabel} color={colors.onPrimary}>
              {t('permissions.header')}
            </AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText style={styles.title} color={colors.onPrimary} accessibilityRole="header">
                {t('permissions.title')}
              </AppText>
              <AppText style={styles.subtitle} color={colors.textSoft}>
                {t('permissions.subtitle')}
              </AppText>
            </View>
            <Image
              source={require('../assets/beemy-approved.png')}
              style={styles.mascot}
              resizeMode="contain"
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>
        </View>

        <View style={styles.content}>
          {load.state === 'loading' ? (
            <StateView state="loading" message={t('permissions.loading')} />
          ) : load.state === 'error' ? (
            <StateView state="error" message={load.message} actionLabel={t('permissions.retry')} onAction={fetchSettings} />
          ) : p ? (
            <>
              <View style={styles.limits}>
                {(['askOver', 'autoUpTo'] as const).map((which) => (
                  <Pressable
                    key={which}
                    onPress={() => openSheet(which)}
                    accessibilityRole="button"
                    accessibilityLabel={t('permissions.editLimit', { label: t(`permissions.${which}`), amount: formatMoney(p[which]) })}
                    style={({ pressed }) => [styles.limitCard, pressed && styles.pressed]}
                  >
                    <AppText style={styles.limitLabel} color={colors.muted}>
                      {t(`permissions.${which}`)}
                    </AppText>
                    <AppText style={styles.limitAmount}>{formatMoney(p[which])}</AppText>
                  </Pressable>
                ))}
              </View>
              {error ? (
                <AppText style={styles.error} color={colors.danger} accessibilityLiveRegion="assertive">
                  {error}
                </AppText>
              ) : null}

              <View style={styles.rows}>
                {PERMISSION_TYPES.map((type, i) => (
                  <View key={type} style={[styles.row, i > 0 && styles.rowLine]}>
                    <View style={styles.rowMain}>
                      <AppText style={styles.rowLabel}>{t(`permissions.type.${type}`)}</AppText>
                      <View style={styles.segment} accessibilityRole="radiogroup" accessibilityLabel={t(`permissions.type.${type}`)}>
                        {MODES.map((mode) => {
                          const on = p.byType[type] === mode;
                          return (
                            <Pressable
                              key={mode}
                              onPress={() => setMode(type, mode)}
                              accessibilityRole="radio"
                              accessibilityState={{ checked: on }}
                              accessibilityLabel={t('permissions.modeLabel', { type: t(`permissions.type.${type}`), mode: t(`permissions.mode.${mode}`) })}
                              style={[styles.option, on && (mode === 'never' ? styles.optionNever : styles.optionOn)]}
                              hitSlop={{ top: 8, bottom: 8 }}
                            >
                              <AppText style={styles.optionText} color={on ? colors.onPrimary : colors.muted}>
                                {t(`permissions.mode.${mode}`)}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                    {type === 'payments' && p.byType.payments === 'ask' ? (
                      <AppText style={styles.rowNote} color={colors.muted}>
                        {t('permissions.paymentsAsk', { limit: formatMoney(p.autoUpTo) })}
                      </AppText>
                    ) : null}
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
        <Pressable onPress={onHistory} accessibilityRole="button" style={({ pressed }) => [styles.history, pressed && styles.pressed]}>
          <AppText style={styles.btnText} color={colors.nightSoft}>
            {t('permissions.history')}
          </AppText>
        </Pressable>
      </View>

      <Modal visible={editing !== null} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <Pressable style={styles.shade} onPress={() => setEditing(null)} accessibilityLabel={t('permissions.sheet.cancel')} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]} accessibilityViewIsModal>
          <AppText style={styles.sheetTitle} accessibilityRole="header">
            {editing ? t(`permissions.${editing}`) : ''}
          </AppText>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            keyboardType="number-pad"
            accessibilityLabel={t('permissions.sheet.amount')}
            placeholder={t('permissions.sheet.amount')}
            placeholderTextColor={colors.muted}
            style={styles.input}
            autoFocus
            onSubmitEditing={saveSheet}
          />
          <Pressable onPress={saveSheet} accessibilityRole="button" style={({ pressed }) => [styles.sheetSave, pressed && styles.pressed]}>
            <AppText style={styles.btnText} color={colors.onPrimary}>
              {t('permissions.sheet.save')}
            </AppText>
          </Pressable>
          <Pressable onPress={() => setEditing(null)} accessibilityRole="button" style={({ pressed }) => [styles.sheetCancel, pressed && styles.pressed]}>
            <AppText style={styles.btnText} color={colors.nightSoft}>
              {t('permissions.sheet.cancel')}
            </AppText>
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: { backgroundColor: colors.nightSoft, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: 20, paddingBottom: 32 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  back: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLabel: { fontFamily: fonts.semibold, fontSize: 17 },
  headerBody: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  headerText: { flex: 1, maxWidth: 230, paddingLeft: 4, gap: spacing.xs },
  title: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 38 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  mascot: { width: 120, height: 105, marginLeft: 'auto', marginRight: -spacing.sm },
  content: { paddingHorizontal: spacing.md, paddingTop: 20, gap: 12 },
  limits: { flexDirection: 'row', gap: 10 },
  limitCard: { flex: 1, backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 16, gap: 2, minHeight: 85 },
  limitLabel: { fontFamily: fonts.regular, fontSize: 13 },
  limitAmount: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 34, color: colors.ink },
  error: { fontFamily: fonts.medium, fontSize: 14, paddingHorizontal: spacing.xs },
  rows: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 2 },
  row: { paddingVertical: 10, gap: 4 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  rowMain: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, minHeight: 31 },
  rowLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
  rowNote: { fontFamily: fonts.regular, fontSize: 12 },
  segment: { flexDirection: 'row', backgroundColor: colors.bg, borderRadius: radius.pill, padding: 3, gap: 2 },
  option: { borderRadius: radius.pill, paddingHorizontal: 9, minHeight: 25, alignItems: 'center', justifyContent: 'center' },
  optionOn: { backgroundColor: colors.nightSoft },
  optionNever: { backgroundColor: colors.danger },
  optionText: { fontFamily: fonts.semibold, fontSize: 12 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg },
  history: { minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.semibold, fontSize: 17 },
  shade: { flex: 1, backgroundColor: 'rgba(21,18,63,0.4)' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 24, gap: 10 },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink },
  input: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    fontFamily: fonts.semibold,
    fontSize: 20,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  sheetSave: { minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center' },
  sheetCancel: { minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
});
