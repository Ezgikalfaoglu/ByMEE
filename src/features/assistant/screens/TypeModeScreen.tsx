/**
 * 19 · BM-024 · Type mode · Berfin  —  route /chat/[chatId]
 *
 * The assistant by keyboard: lavender compact header with "Type it", the
 * mascot and a mic (→ 18), chat bubbles (you right indigo, Beemy left white),
 * quick-reply chips under a Beemy question, an inline result card whose
 * "Book" always goes through the executor, and the "Message Beemy…" input
 * with attach and send. Messages that fail show "Not sent. Tap to retry.";
 * offline messages wait in the queue.
 */

import { Feather, Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, Button, StateView } from '@/components';
import { proposeNow, readProposal } from '@/execution/executor';
import type { Approval, Decision } from '@/execution/types';
import { isServiceError, nextId } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { BeemyMascot } from '../../authority/components/BeemyMascot';
import { registerRequest } from '../../authority/data/actions.mock';
import { readRule } from '../../authority/data/authority.mock';
import { DEFAULT_LIMIT } from '../../authority/lib/authority';
import { useToastIfAvailable } from '../../authority/lib/useToastIfAvailable';
import { ChatBubble } from '../components/ChatBubble';
import { RoundIconButton } from '../components/RoundIconButton';
import { getHistory, sendMessage, type ChatMessage, type ResultCard } from '../data/chat.mock';
import { chatTexts } from '../data/chat.texts';
import type { TaskDraft } from '../lib/understoodFacts';
import { useLiveSession } from '@/features/start-profile/lib/liveMode';

export type TypeModeScreenProps = {
  /** A chat belongs to one task: chatId = taskId. */
  chatId: Id;
  /** Words carried over from 18 (keyboard icon) into the input. */
  initialText?: string;
  onBack: () => void;
  /** Mic → 18 Voice assistant with the chat context. */
  onMic: (draft: string) => void;
  /** Book needs approval → 37 Payment approval with the action id. */
  onNeedsApproval: (actionId: Id) => void;
  /** Booked without approval (allowed by the rule). */
  onBooked?: (approval: Approval, card: ResultCard) => void;
  /** "Start this task" under an understood request → 21 Task summary with the draft. */
  onStartTask?: (draft: TaskDraft) => void;
  onAttach?: () => Promise<{ name: string } | null>;
  offline?: boolean;
  /** Changes when the screen comes back into view (after 37): bookings paid there show as booked. */
  refreshKey?: number;
};

type Line = ChatMessage & { bookResult?: { decision: Decision; actionId: Id }; paid?: boolean };

export function TypeModeScreen({ chatId, initialText = '', onBack, onMic, onNeedsApproval, onBooked, onStartTask, onAttach, offline = false, refreshKey = 0 }: TypeModeScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = chatTexts(tr);
  const live = useLiveSession() !== null;
  const [lines, setLines] = useState<Line[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState(initialText);
  const [typing, setTyping] = useState(false);
  const [chipsHidden, setChipsHidden] = useState(false);
  const [attachments, setAttachments] = useState<string[]>([]);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const toast = useToastIfAvailable();

  const load = useCallback(async () => {
    setLoadError(null);
    setLines(null);
    try {
      const { data } = await getHistory(chatId, lang);
      setLines(data);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [chatId, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  // Back from 37 Payment approval: a bus paid there is booked here too (web test, 17 Dec).
  useEffect(() => {
    setLines((list) =>
      list?.map((l) => (l.card && !l.paid && readProposal(`book-${chatId}-${l.id}`)?.status === 'done' ? { ...l, paid: true } : l)) ?? list,
    );
  }, [refreshKey, chatId, lines?.length]);

  // New messages appear at the bottom and the list auto-scrolls.
  useEffect(() => {
    scroll.current?.scrollToEnd({ animated: true });
  }, [lines?.length, typing]);

  const deliver = useCallback(
    async (line: Line) => {
      setLines((list) => (list ?? []).map((l) => (l.id === line.id ? { ...l, status: 'sending' as const } : l)));
      setTyping(true);
      try {
        const { data } = await sendMessage(chatId, line.text, lang);
        setLines((list) =>
          (list ?? []).map((l) => (l.id === line.id ? { ...l, status: 'sent' as const } : l)).concat(data.reply),
        );
        setChipsHidden(false);
      } catch {
        setLines((list) => (list ?? []).map((l) => (l.id === line.id ? { ...l, status: 'failed' as const } : l)));
      } finally {
        setTyping(false);
      }
    },
    [chatId, lang],
  );

  const send = useCallback(
    (raw: string) => {
      const files = attachments;
      const body = `${raw.trim()}${files.length ? ` (+ ${files.join(', ')})` : ''}`.trim();
      if (!body) return;
      setAttachments([]);
      const line: Line = { id: nextId('msg'), from: 'you', text: body, at: new Date().toISOString(), status: offline ? 'queued' : 'sending' };
      setLines((list) => [...(list ?? []), line]);
      setText('');
      setChipsHidden(true);
      if (!offline) void deliver(line);
    },
    [offline, deliver, attachments],
  );

  const attach = useCallback(async () => {
    const file = await onAttach?.();
    if (file) setAttachments((list) => [...list, file.name]);
  }, [onAttach]);

  // Back online: send what was queued, in order.
  useEffect(() => {
    if (offline || !lines) return;
    const queued = lines.filter((l) => l.status === 'queued');
    if (queued.length) void (async () => {
      for (const line of queued) await deliver(line);
    })();
  }, [offline, lines, deliver]);

  const book = useCallback(
    (line: Line) => {
      const card = line.card;
      if (!card) return;
      const actionId = `book-${chatId}-${line.id}`;
      const decision = readProposal(actionId)?.decision ?? proposeNow({
        id: actionId,
        taskId: chatId,
        type: 'book',
        title: card.title,
        amount: card.amount,
        recipient: card.recipient,
        data: [],
        payload: { seat: card.seat },
        proposedBy: 'booking',
      });
      setLines((list) => (list ?? []).map((l) => (l.id === line.id ? { ...l, bookResult: { decision, actionId } } : l)));

      if (decision.result === 'allowed') {
        const approval = readProposal(actionId)?.approval;
        toast?.(t.booked);
        if (approval) onBooked?.(approval, card);
      } else if (decision.result === 'needs_approval') {
        registerRequest(
          {
            id: actionId,
            taskId: chatId,
            taskTitle: card.title,
            step: { index: 1, total: 1 },
            kind: 'pay',
            summary: card.title,
            what: card.subtitle,
            to: card.recipient,
            file: null,
            lastCheckAt: new Date().toISOString(),
            lastCheckNote: 'seat still free',
            lastCheckOk: true,
            status: 'proposed',
            payment: {
              amount: card.amount,
              purpose: card.title,
              cardLast4: card.cardLast4,
              seat: card.seat,
              leaves: card.leaves,
              refund: card.refund,
              autoLimit: readRule(chatId)?.limitPerAction ?? DEFAULT_LIMIT,
            },
          },
          { id: actionId, taskId: chatId, type: 'book', title: card.title, amount: card.amount, recipient: card.recipient, data: [], payload: {}, proposedBy: 'booking' },
        );
        onNeedsApproval(actionId);
      }
    },
    [chatId, toast, onBooked, onNeedsApproval],
  );

  const canSend = text.trim().length > 0 || attachments.length > 0;
  const last = lines?.at(-1);
  const quickReplies = !chipsHidden && last?.from === 'beemy' ? last.quickReplies ?? [] : [];

  let body;
  if (loadError) {
    body = <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />;
  } else if (!lines) {
    body = <StateView state="loading" message={t.loading} />;
  } else {
    body = (
      <ScrollView ref={scroll} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" testID="messages">
        {lines.map((line) => (
          <View key={line.id} style={styles.item}>
            <ChatBubble
              from={line.from}
              text={line.text}
              senderLabel={line.from === 'you' ? t.you : t.beemy}
              errorText={line.status === 'failed' ? t.notSent : undefined}
              onRetry={line.status === 'failed' ? () => void deliver(line) : undefined}
              note={line.status === 'queued' ? t.queued : undefined}
            />
            {line.card ? (
              <View style={styles.card} testID="result-card">
                <View style={styles.cardTexts}>
                  <AppText style={styles.cardTitle}>{line.card.title}</AppText>
                  <AppText style={styles.cardSubtitle}>{line.card.subtitle}</AppText>
                </View>
                <Button
                  label={t.book}
                  onPress={() => book(line)}
                  fullWidth={false}
                  disabled={line.bookResult?.decision.result === 'allowed' || line.paid || offline}
                  style={styles.bookButton}
                />
              </View>
            ) : null}
            {line.paid ? (
              <AppText color={colors.muted} style={styles.blockedText} accessibilityLiveRegion="polite">
                {t.booked}
              </AppText>
            ) : null}
            {line.task && onStartTask ? (
              <View style={styles.card} testID="task-card">
                <View style={styles.cardTexts}>
                  <AppText style={styles.cardTitle} numberOfLines={2}>{line.task.goal}</AppText>
                  {line.task.facts.length ? (
                    <AppText style={styles.cardSubtitle}>{line.task.facts.map((f) => f.label).join(' · ')}</AppText>
                  ) : null}
                </View>
                <Button
                  label={t.startTask}
                  onPress={() => onStartTask(line.task!)}
                  fullWidth={false}
                  disabled={offline}
                  style={styles.bookButton}
                />
              </View>
            ) : null}
            {line.bookResult?.decision.result === 'blocked' ? (
              <View style={styles.blocked} accessibilityLiveRegion="polite">
                <AppText color={colors.danger} style={styles.blockedText}>
                  {t.blocked(line.bookResult.decision.reason)}
                </AppText>
              </View>
            ) : null}
          </View>
        ))}
        {quickReplies.length ? (
          <View style={styles.chips} testID="quick-replies">
            {quickReplies.map((reply) => (
              <Pressable key={reply} onPress={() => send(reply)} accessibilityRole="button" accessibilityLabel={reply} style={styles.chip}>
                <AppText style={styles.chipText}>{reply}</AppText>
              </Pressable>
            ))}
          </View>
        ) : null}
        {typing ? (
          <View style={styles.typing} accessibilityLabel={t.typing} accessibilityRole="progressbar" testID="typing">
            <ActivityIndicator size="small" color={colors.muted} />
          </View>
        ) : null}
      </ScrollView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.header}>
        <View style={styles.glow} />
        <View style={styles.headerRow}>
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t.back} hitSlop={8} style={styles.roundWhite}>
            <Ionicons name="chevron-back" size={20} color={colors.ink} />
          </Pressable>
          <View>
            <AppText style={styles.title}>{t.title}</AppText>
            {live ? (
              <View style={styles.livePill} testID="live-badge" accessibilityLabel={lang === 'tr' ? 'Canlı mod: Claude Haiku' : 'Live mode: Claude Haiku'}>
                <View style={styles.liveDot} />
                <AppText style={styles.liveText}>{lang === 'tr' ? 'Canlı · Haiku' : 'Live · Haiku'}</AppText>
              </View>
            ) : null}
          </View>
          <View style={styles.mascot}>
            <BeemyMascot mood="thinking" width={84} height={74} />
          </View>
          <Pressable onPress={() => onMic(text)} accessibilityRole="button" accessibilityLabel={t.mic} hitSlop={8} style={styles.roundWhite} testID="mic">
            <Feather name="mic" size={20} color={colors.ink} />
          </Pressable>
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.body}>
        {body}
        {attachments.length ? (
          <View style={styles.attachments} testID="attachments">
            {attachments.map((name, i) => (
              <Pressable key={`${name}-${i}`} onPress={() => setAttachments((list) => list.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={name} style={styles.attachmentChip}>
                <Feather name="paperclip" size={12} color={colors.nightSoft} />
                <AppText style={styles.attachmentText} numberOfLines={1}>{name}</AppText>
                <Feather name="x" size={12} color={colors.muted} />
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={styles.inputBar}>
          <TextInput
            value={text}
            onChangeText={(value) => {
              setText(value);
              if (value.trim()) setChipsHidden(true);
            }}
            placeholder={t.placeholder}
            placeholderTextColor={colors.muted}
            accessibilityLabel={t.placeholder}
            style={styles.input}
            multiline
            onSubmitEditing={() => send(text)}
            blurOnSubmit
            testID="input"
          />
          <RoundIconButton accessibilityLabel={t.attach} onPress={() => void attach()} size={44} light style={styles.attach} testID="attach">
            <Feather name="paperclip" size={18} color={colors.ink} />
          </RoundIconButton>
          <Pressable
            onPress={() => send(text)}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel={t.send}
            accessibilityState={{ disabled: !canSend }}
            style={[styles.send, !canSend && styles.sendDisabled]}
            testID="send"
          >
            <Feather name="send" size={20} color={colors.surface} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#12B76A' },
  liveText: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { backgroundColor: colors.primarySoft, borderBottomLeftRadius: 44, borderBottomRightRadius: 44, paddingHorizontal: 20, paddingBottom: spacing.md, overflow: 'hidden' },
  glow: { position: 'absolute', width: 300, height: 300, borderRadius: 150, top: -75, left: 170, backgroundColor: colors.violet, opacity: 0.1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingTop: spacing.sm + 4 },
  roundWhite: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.ink },
  mascot: { flex: 1, alignItems: 'center' },
  body: { flex: 1 },
  list: { paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.md, gap: 10 },
  item: { gap: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 22, paddingHorizontal: spacing.md, paddingVertical: 14 },
  cardTexts: { flex: 1, gap: 2 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: colors.ink },
  cardSubtitle: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, color: colors.muted },
  bookButton: { backgroundColor: colors.nightSoft, borderRadius: 28, minHeight: 56, paddingHorizontal: spacing.lg },
  blocked: { backgroundColor: colors.dangerSoft, borderRadius: 16, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2 },
  blockedText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.nightSoft },
  typing: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderRadius: 20, borderTopLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 12 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    minHeight: 56,
    paddingLeft: 18,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: 28,
    backgroundColor: colors.surface,
    shadowColor: colors.nightSoft,
    shadowOpacity: 0.08,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 10 },
    elevation: 3,
  },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.ink, maxHeight: 100, paddingVertical: 0 },
  attach: { alignSelf: 'center' },
  attachments: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginHorizontal: spacing.md, marginBottom: spacing.sm },
  attachmentChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, maxWidth: 220 },
  attachmentText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, color: colors.nightSoft, flexShrink: 1 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center' },
  sendDisabled: { opacity: 0.4 },
});
