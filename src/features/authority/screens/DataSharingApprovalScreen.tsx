/**
 * 38 · BM-038 · Data sharing approval · Berfin  —  route /task/[id]/approve-data
 *
 * Sky header with "Share data", "Share these with Acme HR?" and the mascot in
 * Asking mood colour; a checklist of data items (items the form does not need
 * are unticked with the reason; home address is never pre-ticked); the
 * privacy note; "Share N items" (updates with the count, disabled at 0) and
 * "Cancel". Share approves the share_data action through the executor with
 * exactly the ticked items, so the log entry lists them. Back = Cancel.
 */

import { Feather, Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Button, Screen, StateView } from '@/components';
import type { Approval } from '@/execution/types';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { ColourPanel } from '../../assistant/components/ColourPanel';
import { approveShare, cancelAction, getAction } from '../data/actions.mock';
import { shareDataTexts } from '../data/shareData.texts';
import type { ApprovalRequest, ShareItem } from '../types';

export type DataSharingApprovalScreenProps = {
  actionId: Id;
  /** Share → 22 Live plan. */
  onShared: (approval: Approval, items: string[], request: ApprovalRequest) => void;
  /** Cancel and Back → 22 Live plan, action cancelled. */
  onCancelled: (request: ApprovalRequest) => void;
  offline?: boolean;
};

export function DataSharingApprovalScreen({ actionId, onShared, onCancelled, offline = false }: DataSharingApprovalScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = shareDataTexts(tr);
  const [request, setRequest] = useState<ApprovalRequest | null>(null);
  const [items, setItems] = useState<ShareItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'share' | 'cancel' | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    setRequest(null);
    try {
      const { data } = await getAction(actionId, lang);
      setRequest(data);
      setItems(data.share?.items ?? []);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [actionId, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const ticked = items.filter((i) => i.ticked).map((i) => i.label);
  const locked = !request || busy !== null || offline;

  const toggle = (id: Id) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ticked: !i.ticked } : i)));

  const share = useCallback(async () => {
    if (!request || locked || ticked.length === 0) return;
    setBusy('share');
    setError(null);
    try {
      const { data } = await approveShare(request.id, ticked);
      onShared(data, ticked, { ...request, status: 'done' });
    } catch (e) {
      setError(isServiceError(e) ? e.message : t.actionFailed);
      setBusy(null);
    }
  }, [request, locked, ticked, onShared]);

  const cancel = useCallback(async () => {
    if (!request || busy) return;
    setBusy('cancel');
    setError(null);
    try {
      await cancelAction(request.id);
      onCancelled({ ...request, status: 'blocked', blockedReason: 'You cancelled this.' });
    } catch (e) {
      setError(isServiceError(e) ? e.message : t.actionFailed);
      setBusy(null);
    }
  }, [request, busy, onCancelled]);

  let body;
  if (loadError) {
    body = <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />;
  } else if (!request) {
    body = <StateView state="loading" message={t.loading} />;
  } else {
    body = (
      <View style={styles.content}>
        <View style={styles.card} accessibilityRole="list" testID="share-list">
          {items.map((item, index) => (
            <View key={item.id}>
              {index > 0 ? <View style={styles.divider} /> : null}
              <Pressable
                onPress={() => toggle(item.id)}
                disabled={locked}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.ticked, disabled: locked }}
                accessibilityLabel={item.label}
                accessibilityHint={item.hint ?? t.tick}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                testID={`item-${item.id}`}
              >
                <View style={styles.texts}>
                  <AppText style={styles.label}>{item.label}</AppText>
                  {item.hint ? (
                    <AppText muted style={styles.hint}>
                      {item.hint}
                    </AppText>
                  ) : null}
                </View>
                <View style={[styles.box, item.ticked ? styles.boxOn : styles.boxOff]}>
                  {item.ticked ? <Feather name="check" size={15} color={colors.surface} /> : null}
                </View>
              </Pressable>
            </View>
          ))}
        </View>
        <View style={styles.note} accessibilityRole="text">
          <Feather name="lock" size={20} color={colors.primary} />
          <AppText style={styles.noteText}>{t.note}</AppText>
        </View>
        {offline ? (
          <AppText muted style={styles.inline} accessibilityLiveRegion="polite">
            {t.offline}
          </AppText>
        ) : null}
        {error ? (
          <AppText color={colors.danger} style={styles.inline} accessibilityLiveRegion="assertive">
            {error}
          </AppText>
        ) : null}
      </View>
    );
  }

  return (
    <Screen
      edges={['bottom']}
      contentStyle={styles.screenContent}
      header={
        <>
          <StatusBar style="dark" />
          <ColourPanel
            background={colors.infoSoft}
            glow={colors.blue}
            title={t.title}
            heading={t.heading(request?.share?.recipient ?? '')}
            mood="asking"
            backLabel={t.back}
            onBack={() => void cancel()}
          />
        </>
      }
      footer={
        request ? (
          <View style={styles.footer}>
            <Button
              label={t.share(ticked.length)}
              onPress={() => void share()}
              disabled={locked || ticked.length === 0}
              loading={busy === 'share'}
              style={styles.shareButton}
            />
            <Button label={t.cancel} variant="secondary" onPress={() => void cancel()} disabled={busy !== null} fullWidth={false} style={styles.cancelButton} />
          </View>
        ) : null
      }
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenContent: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  content: { paddingHorizontal: spacing.md, marginTop: spacing.lg, gap: spacing.sm + 4 },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 2 },
  divider: { height: 1, backgroundColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingVertical: 11, minHeight: 44 },
  pressed: { opacity: 0.7 },
  texts: { flex: 1, gap: 2 },
  label: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.ink },
  hint: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
  box: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.nightSoft },
  boxOff: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.line },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, backgroundColor: colors.primarySoft, borderRadius: 22, paddingHorizontal: spacing.md, paddingVertical: 14 },
  noteText: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.ink },
  inline: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shareButton: { flex: 1, backgroundColor: colors.nightSoft, borderRadius: 28, minHeight: 56 },
  cancelButton: { backgroundColor: colors.primarySoft, borderWidth: 0, borderRadius: 28, minHeight: 56, paddingHorizontal: spacing.lg },
});
