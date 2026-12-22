/**
 * Done · route /task/[id]/done (22 Dec, Ezgi and Hakan Hoca: "çok soru soruyor; daha basic, direkt
 * sonuç, yaptım ettim gibi konuşsun; istersek düzenleyebilelim").
 *
 * A job you hand over opens here, already done: the helper Beemy's coloured card says what it did in
 * one line ("I booked your table"), shows the option it went with (photo, name, price, how far) and
 * what it understood as small chips. Nothing is asked. "Edit" opens the facts (21) to change them,
 * "Undo" takes the job back, and the other options sit under the card to swap with one tap.
 * In the working app (live) Beemy does not claim a booking: it says it found the best fit.
 */
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Screen, StateView, useToast } from '@/components';
import { isDemo } from '@/edition';
import { useI18n } from '@/i18n';
import type { Id } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';
import { cardSt, HelperCard, MainPill, PAGE, TopBar, Tx } from '../../proactive/components/HelperCard';
import { MINI } from '../../proactive/components/minis';
import { guessHelper, HELPERS, markJobUndone } from '../../proactive/data/brief';
import { rememberUndone } from '../../proactive/data/giveJob';
import { finishTask, stopPlan, switchPick, type FoundOption, type OptionKind } from '../data/plan.mock';
import { getTask, startTask } from '../data/task.mock';
import type { TaskDefinition } from '../types';

export type TaskDoneScreenProps = {
  taskId: Id;
  onEdit: () => void;
  onOpenOption: (optionId: Id) => void;
  onBack: () => void;
};

type Bi = { en: string; tr: string };
const DID: Record<OptionKind, Bi> = {
  table: { en: 'I booked your table', tr: 'Masanı ayırttım' },
  home: { en: 'I found you a flat', tr: 'Sana bir ev buldum' },
  bus: { en: 'I reserved your seat', tr: 'Koltuğunu ayırttım' },
  hotel: { en: 'I booked your hotel', tr: 'Otelini ayırttım' },
  job: { en: 'Your application is ready', tr: 'Başvurun hazır' },
  letter: { en: 'I wrote your cover letter', tr: 'Ön yazını yazdım' },
};

/** What Beemy says it did, in one line. The working app only says what is true: it found the best fit. */
export function didLine(pick: FoundOption | null, title: string, lang: 'en' | 'tr'): string {
  const tr = lang === 'tr';
  if (!isDemo) return pick ? (tr ? 'En uygununu buldum' : 'I found the best fit') : tr ? 'Üzerindeyim, bitince burada' : "I'm on it; it shows here when done";
  if (!pick) return tr ? `Hallettim: ${title}` : `Done: ${title}`;
  return DID[pick.kind][lang];
}

export function TaskDoneScreen({ taskId, onEdit, onOpenOption, onBack }: TaskDoneScreenProps) {
  const { lang } = useI18n();
  const tr = lang === 'tr';
  const toast = useToast();
  const [task, setTask] = useState<TaskDefinition | null>(null);
  const [found, setFound] = useState<FoundOption[]>([]);
  const [pick, setPick] = useState<FoundOption | null>(null);
  const [error, setError] = useState(false);
  const [undone, setUndone] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        let { data } = await getTask(taskId, lang);
        if (data.status === 'draft') data = (await startTask(taskId, lang)).data;
        const done = finishTask(taskId, lang);
        if (!live) return;
        setTask(data);
        setFound(done.plan.found ?? []);
        setPick(done.pick);
      } catch {
        if (live) setError(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [taskId, lang]);

  if (error) return <Screen scroll={false}><StateView state="error" message={tr ? 'Yükleyemedim.' : "Couldn't load this."} /></Screen>;
  if (!task) return <Screen scroll={false}><StateView state="loading" message={tr ? 'Yükleniyor…' : 'Loading…'} /></Screen>;

  const helper = HELPERS[guessHelper(task.transcript || task.goal || '')];
  const ink = MINI[helper.color].ink;
  const chips = [
    { icon: 'calendar' as const, value: task.when },
    { icon: 'people' as const, value: task.who },
    { icon: 'wallet' as const, value: task.budget },
  ].filter((c): c is { icon: 'calendar' | 'people' | 'wallet'; value: string } => !!c.value);
  const others = found.filter((f) => f.id !== pick?.id);
  const photo = pick?.photos?.find((p) => p.uri)?.uri;

  const swap = (option: FoundOption) => {
    const next = switchPick(taskId, option.id, lang);
    if (!next) return;
    setPick(next);
    toast(tr ? `${next.name} ile değiştirdim.` : `Switched to ${next.name}.`);
  };
  const undo = () => {
    stopPlan(taskId);
    markJobUndone(taskId);
    rememberUndone(taskId);
    setUndone(true);
  };

  return (
    <Screen edges={['top', 'bottom']} contentStyle={st.screen} footer={<View style={st.footer}><MainPill label={tr ? 'Tamam' : 'OK'} onPress={onBack} testID="done-ok" /></View>}>
      <StatusBar style="dark" />
      <TopBar title={task.title} backLabel={tr ? 'Geri' : 'Back'} onBack={onBack} />
      <View style={st.body}>
        <HelperCard color={helper.color} name={tr ? helper.name.tr : helper.name.en} line={undone ? (tr ? 'Geri alındı' : 'Undone') : tr ? 'Hallettim' : 'Done'} testID="done-card">
          <View style={st.said}>
            <Ionicons name={undone ? 'arrow-undo' : 'checkmark-circle'} size={28} color="#FFFFFF" />
            <Tx f="display" size={26} lh={1.15} style={{ flex: 1 }}>
              {undone ? (tr ? 'Geri aldım' : 'I took it back') : didLine(pick, task.title, lang)}
            </Tx>
          </View>
          {pick && !undone ? (
            <Pressable accessibilityRole="button" accessibilityLabel={pick.name} onPress={() => onOpenOption(pick.id)} style={({ pressed }) => [st.pick, pressed && { opacity: 0.85 }]} testID="done-pick">
              {photo ? <Image source={{ uri: photo }} style={st.photo} accessibilityIgnoresInvertColors /> : null}
              <View style={st.pickText}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Tx f="bold" size={16} color={PAGE.ink} lines={1}>{pick.name}</Tx>
                  <Tx f="medium" size={13} color={PAGE.sub} lines={1}>{pick.summary}</Tx>
                  {pick.place ? <Tx f="medium" size={12} color={PAGE.sub} lines={1}>{pick.place.distance} · {pick.place.driveMin} {tr ? 'dk arabayla' : 'min by car'}</Tx> : null}
                </View>
                {pick.price != null ? <Tx f="bold" size={15} color={ink}>{formatMoney(pick.price)}{pick.priceNote ? ` ${pick.priceNote}` : ''}</Tx> : null}
                <Ionicons name="chevron-forward" size={18} color={PAGE.sub} />
              </View>
            </Pressable>
          ) : null}
          {chips.length ? (
            <View style={st.chips}>
              {chips.map((c) => (
                <View key={c.icon} style={[st.chip, cardSt.glass]}>
                  <Ionicons name={c.icon} size={14} color="#FFFFFF" />
                  <Tx f="bold" size={13} lines={1}>{c.value}</Tx>
                </View>
              ))}
            </View>
          ) : null}
          {!undone ? (
            <View style={st.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Düzenle' : 'Edit'} onPress={onEdit} style={[st.action, { backgroundColor: '#FFFFFF' }]} testID="done-edit">
                <Ionicons name="create-outline" size={16} color={ink} />
                <Tx f="bold" size={14} color={ink}>{tr ? 'Düzenle' : 'Edit'}</Tx>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Geri al' : 'Undo'} onPress={undo} style={[st.action, cardSt.glass]} testID="done-undo">
                <Ionicons name="arrow-undo" size={16} color="#FFFFFF" />
                <Tx f="bold" size={14}>{tr ? 'Geri al' : 'Undo'}</Tx>
              </Pressable>
            </View>
          ) : null}
        </HelperCard>
        {others.length && !undone ? (
          <View style={st.others}>
            <Tx f="bold" size={13} color={PAGE.sub}>{tr ? 'Diğer seçenekler' : 'Other options'}</Tx>
            {others.map((o) => (
              <Pressable key={o.id} accessibilityRole="button" accessibilityLabel={tr ? `${o.name}, bununla değiştir` : `${o.name}, take this instead`} onPress={() => swap(o)} style={({ pressed }) => [st.other, pressed && { opacity: 0.8 }]} testID={`done-other-${o.id}`}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Tx f="bold" size={14} color={PAGE.ink} lines={1}>{o.name}</Tx>
                  <Tx f="medium" size={12} color={PAGE.sub} lines={1}>{o.summary}</Tx>
                </View>
                {o.price != null ? <Tx f="bold" size={13} color={PAGE.ink}>{formatMoney(o.price)}</Tx> : null}
                <Ionicons name="swap-horizontal" size={18} color={PAGE.violet} />
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  screen: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  body: { paddingHorizontal: 14, gap: 16, paddingBottom: 12 },
  said: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pick: { backgroundColor: '#FFFFFF', borderRadius: 20, overflow: 'hidden' },
  photo: { width: '100%', height: 150 },
  pickText: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, maxWidth: '100%' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 18 },
  others: { gap: 8 },
  other: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: PAGE.line },
  footer: { flexDirection: 'row' },
});
