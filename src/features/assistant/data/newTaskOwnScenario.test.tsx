import { render, screen } from '@testing-library/react-native';
import { I18nProvider } from '@/i18n';
import { resetMockConfig, setMockDelay } from '@/services';
import { resetExecutor } from '@/execution/executor';
import { getAuthoritySetup, resetAuthorityMock } from '@/features/authority/data/authority.mock';
import { AuthorityScreen } from '@/features/authority/screens/AuthorityScreen';
import { getPlan, resetPlanMock, setPlanAutoAdvance } from './plan.mock';
import { createTaskFromDraft, getTask, resetTaskMock, startTask, titleFrom, updateDefinition } from './task.mock';
import type { TaskDraft } from '../lib/understoodFacts';

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Feather: Icon, Ionicons: Icon, MaterialCommunityIcons: Icon };
});

const ANTALYA = /Antalya|Kervan|Sealife|Rixos|hotel|otel/i;

const kadikoyDraft: TaskDraft = {
  goal: "Kadıköy'de cumartesi 20.00 için 4 kişilik masa ayarla",
  when: 'Sat 20:00',
  who: '4 people',
  place: 'Kadıköy',
  budget: null,
  facts: [],
  transcript: "Kadıköy'de cumartesi 20.00 için 4 kişilik masa ayarla",
  language: 'tr',
  question: null,
} as unknown as TaskDraft;

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetPlanMock();
  setPlanAutoAdvance(false);
  resetTaskMock();
  resetAuthorityMock();
  resetExecutor();
});

describe('A new task keeps its own scenario (phone test, 17 Dec: Kadıköy table jumped to Antalya)', () => {
  it('keeps the dot in "20.00" inside the title', () => {
    expect(titleFrom("Kadıköy'de cumartesi 20.00 için masa")).toBe("Kadıköy'de cumartesi 20.00 için masa");
    expect(titleFrom("Kadıköy'de cumartesi 20.00 için 4 kişilik masa ayarla")).toBe("Kadıköy'de cumartesi 20.00 için 4…");
    expect(titleFrom('Bus to İzmir, Friday')).toBe('Bus to İzmir');
    expect(titleFrom(null)).toBe('New task');
  });

  it('summary, permissions and live plan all show the Kadıköy table', async () => {
    const task = createTaskFromDraft(kadikoyDraft);
    expect(task.title).toBe("Kadıköy'de cumartesi 20.00 için 4…");

    const { data: summary } = await getTask(task.id);
    expect(summary.goal).toBe(kadikoyDraft.goal);

    const { data: setup } = await getAuthoritySetup(task.id);
    expect(setup.task.title).toBe(task.title);
    expect(setup.task.shareRecipients).toEqual(['task']);

    await updateDefinition(task.id, { budget: '3000 TL' });
    await startTask(task.id);

    for (const lang of ['en', 'tr'] as const) {
      const { data: plan } = await getPlan(task.id, lang);
      expect(plan.title).toBe(task.title);
      expect(JSON.stringify(plan)).not.toMatch(ANTALYA);
      expect(plan.now?.title).toContain('3000 TL');
      expect(plan.steps.map((s) => s.status)).toEqual(['done', 'running', 'next']);
    }
  });

  it('35 Authority setup shows the new task, not "Antalya trip" or the hotel', async () => {
    const task = createTaskFromDraft(kadikoyDraft);
    await render(
      <I18nProvider initialLang="en">
        <AuthorityScreen taskId={task.id} onSaved={jest.fn()} onBack={jest.fn()} />
      </I18nProvider>,
    );
    expect(await screen.findByText(task.title)).toBeTruthy();
    expect(screen.queryByText('Antalya trip')).toBeNull();
    expect(screen.getByText('Only with who this task needs')).toBeTruthy();
  });

  it('the cards on My tasks get their own permissions header too', async () => {
    const { data } = await getAuthoritySetup('task-kadikoy');
    expect(data.task.title).toBe('Table in Kadıköy');
    const sample = await getAuthoritySetup('task-antalya');
    expect(sample.data.task.title).toBe('Antalya trip');
    expect(sample.data.task.shareRecipients).toEqual(['hotel']);
  });
});
