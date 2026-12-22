import { fireEvent, render as rtlRender, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/components';
import { I18nProvider } from '@/i18n';
import { resetMockConfig, setMockDelay } from '@/services';
import { resetBrief } from '../../proactive/data/brief';
import { giveJob } from '../../proactive/data/giveJob';
import { readPlan, resetPlanMock } from '../data/plan.mock';
import { readTask, resetTaskMock } from '../data/task.mock';
import { TaskDoneScreen } from './TaskDoneScreen';

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Feather: Icon, Ionicons: Icon, MaterialCommunityIcons: Icon };
});

const Wrap = ({ children }: { children: ReactNode }) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <I18nProvider initialLang="tr"><ToastProvider>{children}</ToastProvider></I18nProvider>
  </SafeAreaProvider>
);
const render: typeof rtlRender = (ui, options) => rtlRender(ui, { wrapper: Wrap, ...options });

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetTaskMock();
  resetPlanMock();
  resetBrief();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

async function open(job: string) {
  const id = giveJob(job, 'tr')!;
  const onEdit = jest.fn();
  const onOpenOption = jest.fn();
  const onBack = jest.fn();
  await render(<TaskDoneScreen taskId={id} onEdit={onEdit} onOpenOption={onOpenOption} onBack={onBack} />);
  await screen.findByText('Hallettim');
  return { id, onEdit, onOpenOption, onBack };
}

describe('Done screen (22 Dec, Hakan Hoca: no questions, the result first)', () => {
  it('a job with nothing to pick still ends done, in one line', async () => {
    await open('Spor salonuna yazıl');
    expect(screen.getByText(/^Hallettim: /)).toBeTruthy();
  });

  it('a table job opens already done: Beemy says what it did and shows the table it went with', async () => {
    const { id } = await open("Kadıköy'de cumartesi 20.00 için 4 kişilik masa ayarla");
    expect(screen.getByText('Masanı ayırttım')).toBeTruthy();
    expect(screen.getByTestId('done-pick')).toBeTruthy();
    expect(readTask(id)?.status).toBe('running');
    expect(readPlan(id)?.status).toBe('done');
    // Nothing is asked on the way.
    expect(screen.queryByText(/Birini seç|ayırtmadan önce/)).toBeNull();
  });

  it('a flat job says it found a flat; another option swaps in with one tap', async () => {
    const { id } = await open("Bana Ankara'da kiralık ev bul");
    expect(screen.getByText('Sana bir ev buldum')).toBeTruthy();
    const before = readPlan(id)?.found?.find((f) => f.best)?.id;
    const other = screen.getAllByTestId(/^done-other-/)[0];
    await fireEvent.press(other);
    const after = readPlan(id)?.found?.find((f) => f.best)?.id;
    expect(after).not.toBe(before);
  });

  it('Edit opens the facts, a tap on the option opens its details, and Undo takes it back', async () => {
    const { onEdit, onOpenOption, id } = await open("Kadıköy'de cumartesi 20.00 için 4 kişilik masa ayarla");
    fireEvent.press(screen.getByTestId('done-edit'));
    expect(onEdit).toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('done-pick'));
    expect(onOpenOption).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('done-undo'));
    expect(screen.getByText('Geri aldım')).toBeTruthy();
    expect(readPlan(id)?.status).toBe('stopped');
  });

});
