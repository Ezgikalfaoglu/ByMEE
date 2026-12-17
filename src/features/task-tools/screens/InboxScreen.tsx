/**
 * 29 · Inbox summary (BM-054, Eda). Figma frame: 29 · BM-054 · Inbox summary · Eda. Route: /inbox.
 *
 * Must have (src/features/task-tools/README.md):
 * - Title "3 emails need a reply" and "I read 42 new emails. 39 can wait."
 * - Cards by urgency: Urgent (pink), Reply (amber), Reply (white) with sender, subject, one-line summary
 * - Tap a card → Reply draft (30)
 * - "Draft all 3 replies"
 * - Email is read only; nothing is sent from here
 * The summary comes from the BM-052 messaging tool. Phishing is never shown as "needs a reply".
 * Loading, empty and error states; every text comes from en.json / tr.json.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText, StateView } from "@/components";
import { useI18n } from "@/i18n";
import { isServiceError } from "@/services";
import { colors, fonts, radius, spacing, touchTarget } from "@/theme";
import type { InboxSummary, Urgency } from "@/tools/messaging";
import type { Id } from "@/types/common";
import { getInbox, inboxNow, inboxSource, type InboxSource } from "../data/inbox.mock";
import { router } from "expo-router";
import { useLiveSession } from "@/features/start-profile/lib/liveMode";
import { inboxView } from "../lib/inbox";

export type InboxScreenProps = {
  onBack: () => void;
  /** A card → 30 for that mail. */
  onOpen: (mailId: Id) => void;
  /** "Draft all": 30 for the first mail, then the others in this order. */
  onDraftAll: (mailIds: Id[]) => void;
  /** The moment the inbox is read (tests); the sample inbox's day by default. */
  now?: Date;
  /** Changes when the screen comes back into view (after 30 / 36): the inbox is read again. */
  refreshKey?: number;
};

type Load =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; summary: InboxSummary; source: InboxSource; now: Date };

const CARD: Record<Urgency, { bg: string; pillBg: string; pillText: string }> =
  {
    urgent: {
      bg: colors.dangerSoft,
      pillBg: colors.surface,
      pillText: colors.danger,
    },
    today: {
      bg: colors.amberSoft,
      pillBg: colors.surface,
      pillText: colors.amber,
    },
    later: {
      bg: colors.surface,
      pillBg: colors.surface,
      pillText: colors.primary,
    },
  };

export function InboxScreen({
  onBack,
  onOpen,
  onDraftAll,
  now: nowProp,
  refreshKey = 0,
}: InboxScreenProps) {
  const liveSession = useLiveSession();
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ state: "loading" });

  // Only the latest read may update the screen; a re-read (language switch) keeps the cards until it answers.
  const latest = useRef(0);
  const fetchInbox = useCallback(async () => {
    const request = ++latest.current;
    setLoad((prev) => (prev.state === "ready" ? prev : { state: "loading" }));
    try {
      const { data } = await getInbox(lang);
      if (request === latest.current)
        setLoad({ state: "ready", summary: data, source: inboxSource(), now: inboxNow() });
    } catch (error) {
      if (request === latest.current)
        setLoad({
          state: "error",
          message: isServiceError(error) ? error.message : t("inbox.error"),
        });
    }
  }, [lang, t]);

  // Live mode switched on or off: read again from the right inbox.
  useEffect(() => {
    fetchInbox();
  }, [fetchInbox, liveSession, refreshKey]);

  const view = useMemo(
    () => (load.state === "ready" ? inboxView(load.summary, nowProp ?? load.now, t) : null),
    [load, nowProp, t],
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 96 },
        ]}
      >
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t("inbox.back")}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons
                name="chevron-back"
                size={22}
                color={colors.onPrimary}
              />
            </Pressable>
            <AppText style={styles.headerLabel} color={colors.onPrimary}>
              {t("inbox.header")}
            </AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText
                style={styles.title}
                color={colors.onPrimary}
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
              >
                {view ? view.title : " "}
              </AppText>
              {view ? (
                <AppText style={styles.subtitle} color={colors.textSoft}>
                  {view.subtitle}
                </AppText>
              ) : null}
            </View>
            <Image
              source={require("../assets/beemy-researching.png")}
              style={styles.mascot}
              resizeMode="contain"
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>
        </View>

        <View style={styles.content}>
          {load.state === "ready" && load.source === "live" ? (
            <View style={styles.liveNote} testID="inbox-live">
              <AppText style={styles.liveText}>
                {lang === "tr" ? "Canlı · Gmail’iniz. Onayınız olmadan hiçbir şey gönderilmez." : "Live · your Gmail. Nothing is sent without your approval."}
              </AppText>
            </View>
          ) : load.state === "ready" && liveSession ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/profile/sources" as never)}
              style={styles.liveNote}
              testID="inbox-sample-live"
            >
              <AppText style={styles.liveText}>
                {lang === "tr" ? "Örnek gelen kutusu. Gerçek postalarınız için Google’ı bağlayın →" : "Sample inbox. Connect Google to read your real mail →"}
              </AppText>
            </Pressable>
          ) : null}
          {load.state === "loading" ? (
            <StateView state="loading" message={t("inbox.loading")} />
          ) : load.state === "error" ? (
            <StateView
              state="error"
              message={load.message}
              actionLabel={t("inbox.retry")}
              onAction={() => {
                setLoad({ state: "loading" });
                fetchInbox();
              }}
            />
          ) : !view || view.cards.length === 0 ? (
            <>
              <StateView state="empty" message={t("inbox.empty")} />
              {view?.canWait ? (
                <AppText style={styles.footnote} color={colors.muted}>
                  {view.canWait}
                </AppText>
              ) : null}
            </>
          ) : (
            <>
              {view.cards.map((card) => {
                const c = CARD[card.urgency];
                return (
                  <Pressable
                    key={card.id}
                    onPress={() => onOpen(card.id)}
                    accessibilityRole="button"
                    accessibilityLabel={card.a11y}
                    style={({ pressed }) => [
                      styles.card,
                      { backgroundColor: c.bg },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.cardTop}>
                      <View
                        style={[styles.pill, { backgroundColor: c.pillBg }]}
                      >
                        <AppText style={styles.pillText} color={c.pillText}>
                          {card.pill}
                        </AppText>
                      </View>
                      <AppText
                        style={styles.when}
                        color={colors.muted}
                        numberOfLines={1}
                      >
                        {card.when}
                      </AppText>
                    </View>
                    <AppText style={styles.heading} numberOfLines={1}>
                      {card.heading}
                    </AppText>
                    <AppText
                      style={styles.summary}
                      color={colors.muted}
                      numberOfLines={2}
                    >
                      {card.summary}
                    </AppText>
                  </Pressable>
                );
              })}
              {view.suspicious ? (
                <View style={styles.warning} accessible>
                  <Ionicons
                    name="warning-outline"
                    size={18}
                    color={colors.danger}
                  />
                  <AppText style={styles.warningText} color={colors.danger}>
                    {view.suspicious}
                  </AppText>
                </View>
              ) : null}
              {view.canWait ? (
                <AppText style={styles.footnote} color={colors.muted}>
                  {view.canWait}
                </AppText>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>

      {view?.draftAll && load.state === "ready" ? (
        <View
          style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}
        >
          <Pressable
            onPress={() =>
              onDraftAll(load.summary.needReply.map((x) => x.mail.id))
            }
            accessibilityRole="button"
            accessibilityHint={t("inbox.readOnly")}
            style={({ pressed }) => [
              styles.draftAll,
              pressed && styles.pressed,
            ]}
          >
            <AppText style={styles.draftAllText} color={colors.onPrimary}>
              {view.draftAll}
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  liveNote: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  liveText: { fontSize: 13, lineHeight: 18, fontFamily: fonts.semibold },
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: {
    backgroundColor: colors.nightSoft,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    paddingHorizontal: 20,
    paddingBottom: 32,
    overflow: "hidden",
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
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerLabel: { fontFamily: fonts.semibold, fontSize: 17 },
  headerBody: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: spacing.md,
  },
  headerText: { flex: 1, maxWidth: 240, paddingLeft: 4, gap: spacing.sm },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  mascot: { width: 120, height: 105, marginRight: -spacing.sm },
  content: { paddingHorizontal: spacing.md, paddingTop: 20, gap: 10 },
  card: {
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 4,
    minHeight: 99,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: 2,
  },
  pill: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  pillText: { fontFamily: fonts.semibold, fontSize: 12 },
  when: {
    flex: 1,
    textAlign: "right",
    fontFamily: fonts.regular,
    fontSize: 13,
  },
  heading: {
    fontFamily: fonts.bold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.ink,
  },
  summary: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 18 },
  warning: {
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "center",
    backgroundColor: colors.dangerSoft,
    borderRadius: 16,
    padding: 12,
  },
  warningText: { flex: 1, fontFamily: fonts.medium, fontSize: 13 },
  footnote: {
    fontFamily: fonts.regular,
    fontSize: 13,
    textAlign: "center",
    marginTop: 2,
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    backgroundColor: colors.bg,
  },
  draftAll: {
    minHeight: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.nightSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  draftAllText: { fontFamily: fonts.semibold, fontSize: 17 },
  pressed: { opacity: 0.85 },
});
