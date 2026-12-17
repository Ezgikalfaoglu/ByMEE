/**
 * 31 · Message search (BM-076, Eda). Figma frame: 31 · BM-076 · Message search · Eda. Route: /inbox/search.
 *
 * Must have (README + v6.3 ticket):
 * - Search field with voice input (mic → useSpeech, BM-015)
 * - Filter chips (Last 30 days, Gmail, With files)
 * - Answer card in indigo with source and "Add to calendar" (calendar tool → executor)
 * - List of matching emails with date; no clear answer → only the list with the note
 * - Read only. Searching: spinner in the field. Empty: "No emails match." Error standard.
 * - The answer card is announced (screen reader).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useMemo, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import { useSpeech, type SpeechEngine } from '@/voice';
import { addAnswerToCalendar, isAnswerAdded, searchMessages, type AddOutcome } from '../data/messageSearch.mock';
import { SEARCH_FILTERS, shortDate, snippet, type SearchFilter, type SearchResult } from '../lib/messageSearch';

export type MessageSearchScreenProps = {
  onBack: () => void;
  /** "Add to calendar": approve → 36 is routed by the route; added, clash and blocked show here. */
  onAdded: (outcome: AddOutcome) => void;
  /** Tap on an e-mail: opens it in the mail app (outside Beemy). */
  onOpenEmail: (mailId: string) => void;
  /** The first question (frame 31: "When is my interview?"); empty = start empty. */
  initialQuery?: string;
  /** Tests pass a speech engine; the app uses the default. */
  speechEngine?: SpeechEngine;
  /** Changes when the screen comes back into view (after 36): "Add to calendar" is read again. */
  refreshKey?: number;
};

type Load = { state: 'idle' } | { state: 'searching' } | { state: 'error'; message: string } | { state: 'ready'; result: SearchResult; query: string };

export function MessageSearchScreen({ onBack, onAdded, onOpenEmail, initialQuery, speechEngine, refreshKey = 0 }: MessageSearchScreenProps) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState(initialQuery ?? t('search.placeholder'));
  const [filters, setFilters] = useState<SearchFilter[]>([]);
  const [load, setLoad] = useState<Load>({ state: 'idle' });
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [adding, setAdding] = useState(false);
  const latest = useRef(0);
  const speech = useSpeech({ engine: speechEngine, appLanguage: lang });

  const search = useCallback(
    async (q: string, f: SearchFilter[]) => {
      const text = q.trim();
      const request = ++latest.current;
      setNote(null);
      if (!text) {
        setLoad({ state: 'idle' });
        return;
      }
      setLoad({ state: 'searching' });
      try {
        const { data } = await searchMessages(text, f);
        if (request === latest.current) setLoad({ state: 'ready', result: data, query: text });
      } catch (error) {
        if (request === latest.current) setLoad({ state: 'error', message: isServiceError(error) ? error.message : t('search.error') });
      }
    },
    [t],
  );

  // Frame 31 opens with the question already asked.
  useEffect(() => {
    search(query, filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleFilter = (f: SearchFilter) => {
    const next = filters.includes(f) ? filters.filter((x) => x !== f) : [...filters, f];
    setFilters(next);
    search(query, next);
  };

  // Voice: the words fill the field while listening; stopping searches for them.
  useEffect(() => {
    if (speech.state === 'listening' && speech.partial) setQuery(speech.partial);
  }, [speech.state, speech.partial]);

  const toggleMic = async () => {
    if (speech.state === 'listening') {
      const heard = await speech.stop();
      const text = heard?.transcript?.trim() || speech.partial.trim();
      if (text) {
        setQuery(text);
        search(text, filters);
      }
    } else {
      await speech.start();
    }
  };

  const result = load.state === 'ready' ? load.result : null;
  const answer = result?.answer ?? null;
  // Back from 36 (Eda's test, 17 Dec): an added answer says so and cannot be added twice.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const added = useMemo(() => (answer ? isAnswerAdded(answer.mailId) : false), [answer, refreshKey, note]);

  const add = async () => {
    if (!answer || adding) return;
    setAdding(true);
    setNote(null);
    try {
      const { data } = await addAnswerToCalendar(answer, lang);
      if (data.kind === 'added') setNote({ text: t('search.added'), bad: false });
      else if (data.kind === 'clash') setNote({ text: t('search.clash', { with: data.with }), bad: true });
      else if (data.kind === 'blocked') setNote({ text: t('search.blocked', { reason: data.reason }), bad: true });
      onAdded(data);
    } catch (error) {
      setNote({ text: error instanceof Error ? error.message : t('search.error'), bad: true });
    } finally {
      setAdding(false);
    }
  };

  const listening = speech.state === 'listening';
  const count = result?.emails.length ?? 0;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + spacing.lg }]} keyboardShouldPersistTaps="handled">
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t('search.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.ink} />
            </Pressable>
            <AppText style={styles.title} accessibilityRole="header">
              {t('search.title')}
            </AppText>
            <Image
              source={require('../assets/beemy-researching.png')}
              style={styles.mascot}
              resizeMode="contain"
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>

          <View style={styles.field}>
            {load.state === 'searching' ? (
              <ActivityIndicator color={colors.muted} accessibilityLabel={t('search.searching')} />
            ) : (
              <Ionicons name="search" size={20} color={colors.muted} />
            )}
            <TextInput
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => search(query, filters)}
              returnKeyType="search"
              placeholder={t('search.placeholder')}
              placeholderTextColor={colors.muted}
              accessibilityLabel={t('search.fieldLabel')}
              style={styles.input}
            />
            <Pressable
              onPress={toggleMic}
              accessibilityRole="button"
              accessibilityLabel={listening ? t('search.micStop') : t('search.mic')}
              accessibilityState={{ selected: listening }}
              style={({ pressed }) => [styles.mic, listening && styles.micOn, pressed && styles.pressed]}
            >
              <Ionicons name={listening ? 'stop' : 'mic-outline'} size={18} color={colors.onPrimary} />
            </Pressable>
          </View>
          {listening ? (
            <AppText style={styles.listening} color={colors.violet} accessibilityLiveRegion="polite">
              {t('search.listening')}
            </AppText>
          ) : null}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {SEARCH_FILTERS.map((f) => {
              const on = filters.includes(f);
              return (
                <Pressable
                  key={f}
                  onPress={() => toggleFilter(f)}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={t(`search.filter.${f}`)}
                  style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
                >
                  <AppText style={styles.chipText} color={on ? colors.onPrimary : colors.ink}>
                    {t(`search.filter.${f}`)}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.content}>
          {load.state === 'error' ? (
            <StateView state="error" message={load.message} actionLabel={t('search.retry')} onAction={() => search(query, filters)} />
          ) : load.state === 'idle' ? (
            <StateView state="empty" message={t('search.start')} />
          ) : load.state === 'searching' ? null : count === 0 ? (
            <StateView state="empty" message={t('search.empty')} />
          ) : (
            <>
              {answer ? (
                <View
                  style={styles.answer}
                  accessible
                  accessibilityLiveRegion="polite"
                  accessibilityLabel={t('search.answerLabel', {
                    answer: answer.text[lang],
                    from: answer.from,
                    date: shortDate(answer.receivedAt, lang),
                  })}
                >
                  <AppText style={styles.answerLabel} color={colors.textSoft}>
                    {t('search.answer')}
                  </AppText>
                  <AppText style={styles.answerText} color={colors.onPrimary}>
                    {answer.text[lang]}
                  </AppText>
                  <AppText style={styles.source} color={colors.textSoft}>
                    {t('search.source', { from: answer.from, date: shortDate(answer.receivedAt, lang) })}
                  </AppText>
                </View>
              ) : (
                <AppText style={styles.noAnswer} color={colors.muted}>
                  {t('search.noClearAnswer')}
                </AppText>
              )}
              {answer && added && !note ? (
                <AppText style={styles.note} color={colors.success} accessibilityLiveRegion="polite" testID="search-added">
                  {t('search.added')}
                </AppText>
              ) : null}
              {answer && !added ? (
                <Pressable
                  onPress={add}
                  disabled={adding}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: adding, busy: adding }}
                  style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
                >
                  {adding ? <ActivityIndicator color={colors.ink} /> : <AppText style={styles.addText}>{t('search.addToCalendar')}</AppText>}
                </Pressable>
              ) : null}
              {note ? (
                <AppText style={[styles.note, note.bad && styles.noteBad]} color={note.bad ? colors.danger : colors.success} accessibilityLiveRegion="polite">
                  {note.text}
                </AppText>
              ) : null}

              <AppText style={styles.count} color={colors.muted}>
                {count === 1 ? t('search.count.one') : t('search.count.many', { n: count })}
              </AppText>
              <View style={styles.list}>
                {result!.emails.map(({ mail }, i) => (
                  <Pressable
                    key={mail.id}
                    onPress={() => onOpenEmail(mail.id)}
                    accessibilityRole="button"
                    accessibilityLabel={t('search.rowLabel', { from: mail.name ?? mail.from, snippet: snippet(mail), date: shortDate(mail.receivedAt, lang) })}
                    accessibilityHint={t('search.openHint')}
                    style={({ pressed }) => [styles.row, i > 0 && styles.rowLine, pressed && styles.pressed]}
                  >
                    <View style={styles.rowText}>
                      <AppText style={styles.sender} numberOfLines={1}>
                        {mail.name ?? mail.from}
                      </AppText>
                      <AppText style={styles.snippet} color={colors.muted} numberOfLines={1}>
                        {snippet(mail)}
                      </AppText>
                    </View>
                    <AppText style={styles.date}>{shortDate(mail.receivedAt, lang)}</AppText>
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: { backgroundColor: colors.infoSoft, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: spacing.md, paddingBottom: 24, gap: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingHorizontal: 4 },
  back: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
  mascot: { width: 80, height: 70, marginRight: -spacing.sm },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingLeft: 18,
    paddingRight: 8,
    minHeight: 56,
  },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 16, color: colors.ink, paddingVertical: 12 },
  mic: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.violet, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: colors.danger },
  listening: { fontFamily: fonts.medium, fontSize: 13, paddingHorizontal: spacing.xs },
  chips: { gap: 8 },
  chip: { borderRadius: radius.pill, backgroundColor: colors.surface, paddingHorizontal: 12, minHeight: 32, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.nightSoft },
  chipText: { fontFamily: fonts.medium, fontSize: 13 },
  content: { paddingHorizontal: spacing.md, paddingTop: 20, gap: 12 },
  answer: { backgroundColor: colors.nightSoft, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 4, gap: 6, marginBottom: -12 },
  answerLabel: { fontFamily: fonts.regular, fontSize: 12 },
  answerText: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 25 },
  source: { fontFamily: fonts.regular, fontSize: 12 },
  addBtn: {
    alignSelf: 'stretch',
    backgroundColor: colors.nightSoft,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
  },
  addText: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    overflow: 'hidden',
    paddingHorizontal: 24,
    paddingVertical: 16,
    fontFamily: fonts.semibold,
    fontSize: 17,
    color: colors.ink,
  },
  noAnswer: { fontFamily: fonts.medium, fontSize: 14, paddingHorizontal: spacing.xs },
  note: { fontFamily: fonts.medium, fontSize: 14, paddingHorizontal: spacing.xs },
  noteBad: { backgroundColor: colors.dangerSoft, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  count: { fontFamily: fonts.semibold, fontSize: 13, marginTop: 4 },
  list: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 63, paddingVertical: 10 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  rowText: { flex: 1, gap: 2 },
  sender: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  snippet: { fontFamily: fonts.regular, fontSize: 12 },
  date: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  pressed: { opacity: 0.85 },
});
