/**
 * 30 · Reply draft (BM-055, Eda). Figma frame: 30 · BM-055 · Reply draft · Eda. Route: /inbox/[messageId]/reply.
 *
 * Must have (src/features/task-tools/README.md):
 * - Short view of their email
 * - Draft card with a violet border, editable text
 * - Tone chips Formal / Friendly / Shorter re-write the draft
 * - Attached file shown as a pill
 * - Mic to edit by voice; "Approve and send" goes through approval rules
 * The draft comes from the BM-052 messaging tool, in the language of the e-mail. "Approve and send"
 * proposes send_email to the executor: sent, approve on 36, or blocked with the reason. A draft that
 * still has the [your answer] placeholder cannot be sent. Phishing cannot be answered.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText, StateView } from "@/components";
import { useI18n } from "@/i18n";
import { isServiceError } from "@/services";
import { colors, fonts, radius, spacing, touchTarget } from "@/theme";
import { TONES, type Tone } from "@/tools/messaging";
import type { Id } from "@/types/common";
import {
  getReply,
  sendReply,
  replyStatus,
  type ReplyLoad,
  type SendOutcome,
} from "../data/inbox.mock";

export type ReplyDraftScreenProps = {
  mailId: Id;
  onBack: () => void;
  /** After "Approve and send": sent, approve (→ 36) or blocked is shown / routed by the route. */
  onSent: (outcome: SendOutcome) => void;
  /** Voice editing (BM-015). Not set = the mic says it is not available and the text stays editable. */
  onVoice?: () => void;
  /** "Reply 1 of 3" when opened from "Draft all". */
  progress?: { index: number; total: number };
  /** Changes when the screen comes back into view (after 36): the reply's status is read again. */
  refreshKey?: number;
  /** After a sent reply: the next draft ("Draft all") or back to the inbox. */
  onNext?: () => void;
  /** True when "Draft all" has another draft after this one. */
  hasNext?: boolean;
};

type Load =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "missing" }
  | { state: "ready"; reply: ReplyLoad };

const PLACEHOLDER = /\[(your answer|cevabın)\]/;

export function ReplyDraftScreen({
  mailId,
  onBack,
  onSent,
  onVoice,
  progress,
  refreshKey = 0,
  onNext,
  hasNext = false,
}: ReplyDraftScreenProps) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [tone, setTone] = useState<Tone>("formal");
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [text, setText] = useState("");
  const [height, setHeight] = useState(176);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  // Back from 36 (Eda's test, 17 Dec): an approved reply says it went and cannot be sent twice.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const status = useMemo(() => replyStatus(mailId), [mailId, refreshKey, note]);

  // Only the latest request may update the screen (tapping tones quickly must not show an older draft).
  const latest = useRef(0);

  const fetchDraft = useCallback(
    async (nextTone: Tone) => {
      const request = ++latest.current;
      setLoad((prev) => (prev.state === "ready" ? prev : { state: "loading" }));
      try {
        const { data } = await getReply(mailId, nextTone, lang);
        if (request !== latest.current) return;
        if (!data) {
          setLoad({ state: "missing" });
          return;
        }
        setLoad({ state: "ready", reply: data });
        setText(data.draft.body);
      } catch (error) {
        if (request !== latest.current) return;
        setLoad({
          state: "error",
          message: isServiceError(error) ? error.message : t("reply.error"),
        });
      }
    },
    [mailId, lang, t],
  );

  useEffect(() => {
    fetchDraft(tone);
    // A new tone re-writes the draft from the tool (the user's edits are replaced, like on frame 30).
  }, [fetchDraft, tone]);

  const send = async () => {
    if (load.state !== "ready" || sending) return;
    if (PLACEHOLDER.test(text)) {
      setNote({ text: t("reply.needsAnswer"), bad: true });
      return;
    }
    setSending(true);
    setNote(null);
    try {
      const { data } = await sendReply(load.reply.draft, text, lang);
      if (data.kind === "blocked")
        setNote({
          text: t("reply.blocked", { reason: data.reason }),
          bad: true,
        });
      else {
        if (data.kind === "sent")
          setNote({
            text: t("reply.sent", { name: load.reply.draft.name }),
            bad: false,
          });
        onSent(data);
      }
    } catch (error) {
      setNote({
        text: isServiceError(error) ? error.message : t("reply.error"),
        bad: true,
      });
    } finally {
      setSending(false);
    }
  };

  const voice = () => {
    if (onVoice) onVoice();
    else setNote({ text: t("reply.micUnavailable"), bad: false });
  };

  const ready = load.state === "ready" ? load.reply : null;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 96 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t("reply.back")}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.ink} />
            </Pressable>
            <AppText style={styles.headerLabel}>{t("reply.header")}</AppText>
            {progress ? (
              <AppText style={styles.progress} color={colors.muted}>
                {t("reply.progress", { i: progress.index, n: progress.total })}
              </AppText>
            ) : null}
          </View>
          <View style={styles.headerBody}>
            <AppText
              style={styles.title}
              accessibilityRole="header"
              numberOfLines={2}
            >
              {ready ? t("reply.to", { name: ready.draft.name }) : " "}
            </AppText>
            <Image
              source={require("../assets/beemy-thinking.png")}
              style={styles.mascot}
              resizeMode="contain"
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>
        </View>

        <View style={styles.content}>
          {load.state === "loading" ? (
            <StateView state="loading" message={t("reply.loading")} />
          ) : load.state === "error" ? (
            <StateView
              state="error"
              message={load.message}
              actionLabel={t("reply.retry")}
              onAction={() => fetchDraft(tone)}
            />
          ) : load.state === "missing" || !ready ? (
            <StateView
              state="empty"
              message={t("reply.notFound")}
              actionLabel={t("reply.backToInbox")}
              onAction={onBack}
            />
          ) : (
            <>
              <View style={styles.theirs} accessible>
                <AppText style={styles.cardLabel} color={colors.muted}>
                  {t("reply.theirEmail")}
                </AppText>
                <AppText style={styles.theirsText} numberOfLines={3}>
                  {ready.mail.body ?? ready.mail.subject}
                </AppText>
              </View>

              <View style={styles.draft}>
                <AppText style={styles.cardLabel} color={colors.violet}>
                  {t("reply.myDraft")}
                </AppText>
                <TextInput
                  value={text}
                  onChangeText={setText}
                  multiline
                  accessibilityLabel={t("reply.draftLabel")}
                  style={[styles.draftText, { height }]}
                  textAlignVertical="top"
                  scrollEnabled={false}
                  onContentSizeChange={(e) =>
                    setHeight(
                      Math.max(
                        176,
                        Math.ceil(e.nativeEvent.contentSize.height),
                      ),
                    )
                  }
                />
              </View>

              <View style={styles.chips} accessibilityRole="radiogroup">
                {TONES.map((x) => {
                  const on = x === tone;
                  return (
                    <Pressable
                      key={x}
                      onPress={() => setTone(x)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={t("reply.toneA11y", {
                        tone: t(`reply.tone.${x}`),
                      })}
                      style={({ pressed }) => [
                        styles.chip,
                        on && styles.chipOn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppText
                        style={styles.chipText}
                        color={on ? colors.onPrimary : colors.ink}
                      >
                        {t(`reply.tone.${x}`)}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              {ready.draft.attachments.map((file) => (
                <View
                  key={file}
                  style={styles.file}
                  accessible
                  accessibilityLabel={t("reply.attachment", { file })}
                >
                  <Ionicons
                    name="document-outline"
                    size={14}
                    color={colors.ink}
                  />
                  <AppText style={styles.fileText} numberOfLines={1}>
                    {file}
                  </AppText>
                </View>
              ))}

              {status === "sent" && !note ? (
                <AppText
                  style={styles.note}
                  color={colors.success}
                  accessibilityLiveRegion="assertive"
                  testID="reply-sent"
                >
                  {t("reply.approvedSent", { name: load.state === "ready" ? load.reply.draft.name : "" })}
                </AppText>
              ) : null}
              {note ? (
                <AppText
                  style={styles.note}
                  color={note.bad ? colors.danger : colors.success}
                  accessibilityLiveRegion="assertive"
                >
                  {note.text}
                </AppText>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>

      {ready ? (
        <View
          style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}
        >
          <Pressable
            onPress={voice}
            accessibilityRole="button"
            accessibilityLabel={t("reply.mic")}
            style={({ pressed }) => [styles.mic, pressed && styles.pressed]}
          >
            <Ionicons name="mic-outline" size={22} color={colors.onPrimary} />
          </Pressable>
          {status === "sent" ? (
            <Pressable
              onPress={onNext ?? onBack}
              accessibilityRole="button"
              style={({ pressed }) => [styles.send, pressed && styles.pressed]}
            >
              <AppText style={styles.sendText} color={colors.onPrimary}>
                {hasNext ? t("reply.next") : t("reply.backToInbox")}
              </AppText>
            </Pressable>
          ) : (
          <Pressable
            onPress={send}
            disabled={sending}
            accessibilityRole="button"
            accessibilityLabel={t("reply.approveSendA11y", {
              name: ready.draft.name,
            })}
            accessibilityState={{ busy: sending, disabled: sending }}
            style={({ pressed }) => [styles.send, pressed && styles.pressed]}
          >
            {sending ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <AppText style={styles.sendText} color={colors.onPrimary}>
                {t("reply.approveSend")}
              </AppText>
            )}
          </Pressable>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: {
    backgroundColor: colors.primarySoft,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: touchTarget,
  },
  back: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  headerLabel: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
  progress: { marginLeft: "auto", fontFamily: fonts.medium, fontSize: 13 },
  headerBody: { flexDirection: "row", alignItems: "center" },
  title: {
    flex: 1,
    paddingLeft: 4,
    fontFamily: fonts.bold,
    fontSize: 28,
    lineHeight: 34,
    color: colors.ink,
  },
  mascot: { width: 96, height: 84 },
  content: { paddingHorizontal: spacing.md, paddingTop: 16, gap: 10 },
  theirs: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 4,
  },
  cardLabel: { fontFamily: fonts.medium, fontSize: 13 },
  theirsText: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  draft: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: colors.violet,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
    gap: 6,
  },
  draftText: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
    padding: 0,
  },
  chips: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  chip: {
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    minHeight: 36,
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.nightSoft },
  chipText: { fontFamily: fonts.semibold, fontSize: 14 },
  file: {
    flexDirection: "row",
    alignSelf: "flex-start",
    alignItems: "center",
    gap: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    minHeight: 32,
  },
  fileText: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  note: {
    fontFamily: fonts.medium,
    fontSize: 14,
    paddingHorizontal: spacing.xs,
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    backgroundColor: colors.bg,
  },
  mic: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.violet,
    alignItems: "center",
    justifyContent: "center",
  },
  send: {
    flex: 1,
    minHeight: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.nightSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  sendText: { fontFamily: fonts.semibold, fontSize: 17 },
  pressed: { opacity: 0.85 },
});
