import { act, fireEvent, render as rtlRender, screen, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';
import { I18nProvider } from '@/i18n';
import { resetMockConfig, setMockDelay } from '@/services';
import { resetExecutor } from '@/execution/executor';
import { resetPlanMock, setPlanAutoAdvance } from '../data/plan.mock';
import { LivePlanScreen } from './LivePlanScreen';

const wrapper = (lang: 'en' | 'tr') => ({ children }: { children: ReactNode }) => <I18nProvider initialLang={lang}>{children}</I18nProvider>;

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Feather: Icon, Ionicons: Icon, MaterialCommunityIcons: Icon };
});

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetPlanMock();
  setPlanAutoAdvance(false);
  resetExecutor();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

const handlers = () => ({
  onBack: jest.fn(), onAgents: jest.fn(), onApprove: jest.fn(), onLogEntry: jest.fn(), onChangePlan: jest.fn(),
  onStop: jest.fn(), onCompleted: jest.fn(), onPlanChanged: jest.fn(), onNoValidOption: jest.fn(), onVoice: jest.fn(), onOpenOption: jest.fn(),
});

async function show(taskId: string, lang: 'en' | 'tr' = 'en') {
  const h = handlers();
  await rtlRender(<LivePlanScreen taskId={taskId} pollIntervalMs={100000} {...h} />, { wrapper: wrapper(lang) });
  await screen.findByTestId('timeline');
  return h;
}

describe('22 · Live plan shows what was found, as a chat too (demo feedback, 17 Dec)', () => {
  it('the flat search shows each flat with a picture, summary, price and where it was found', async () => {
    await show('task-flat');
    expect(screen.getByText('Found 3 options')).toBeTruthy();
    expect(screen.getByTestId('option-flat-kizilay')).toBeTruthy();
    expect(screen.getAllByTestId('picture-home', { includeHiddenElements: true })).toHaveLength(3);
    expect(within(screen.getByTestId('option-flat-kizilay')).getByText('2+1 near Kızılay, 90 m²')).toBeTruthy();
    expect(screen.getByText('Best match')).toBeTruthy();
    // 22 Dec audit: no source line on each card; it is still read out and on the option's page.
    expect(screen.queryAllByText('Found on: Rental flat listings · demo data')).toHaveLength(0);
    expect(screen.getAllByLabelText(/Found on: Rental flat listings · demo data/)).toHaveLength(3);
    expect(screen.getByText('₺21.500 / month')).toBeTruthy();
  });

  it('every demo source still says it is demo data (read out), in Turkish too', async () => {
    await show('task-kadikoy', 'tr');
    expect(screen.getByText('3 seçenek bulundu')).toBeTruthy();
    expect(screen.getAllByLabelText(/Bulunduğu yer: Restoran rezervasyon ilanları · demo veri/)).toHaveLength(3);
    expect(screen.getAllByTestId('picture-table', { includeHiddenElements: true })).toHaveLength(3);
  });

  it('"Chat" tells the steps as a conversation: your request, the agents, "…" while one works', async () => {
    await show('task-flat');
    await fireEvent.press(screen.getByRole('radio', { name: 'Chat' }));
    expect(screen.getByTestId('plan-chat')).toBeTruthy();
    expect(screen.queryByTestId('timeline')).toBeNull();
    expect(screen.getByText('A 2+1 flat in Çankaya near the metro, up to ₺22.000 a month, by February')).toBeTruthy();
    expect(screen.getByText('Understood budget and area')).toBeTruthy();
    expect(screen.getByText('Searching 2+1 flats near the metro')).toBeTruthy();
    expect(screen.getByTestId('typing-dots')).toBeTruthy();
    // Steps that have not started yet are not in the chat.
    expect(screen.queryByText('Arrange the viewings')).toBeNull();
    // What was found shows inside the conversation.
    expect(screen.getByTestId('option-flat-kizilay')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Plan' }));
    expect(screen.getByTestId('timeline')).toBeTruthy();
  });

  it('an approval step in the chat opens the approval, like on the timeline', async () => {
    const h = await show('demo');
    await fireEvent.press(screen.getByRole('radio', { name: 'Chat' }));
    await fireEvent.press(screen.getByRole('button', { name: /Ask you to approve the hotel, Approval/ }));
    expect(h.onApprove).toHaveBeenCalledWith('book-demo', expect.objectContaining({ id: 's4' }));
  });

  it('the mic opens the voice assistant', async () => {
    const h = await show('task-kadikoy');
    await fireEvent.press(screen.getByRole('button', { name: 'Talk to Beemy' }));
    expect(h.onVoice).toHaveBeenCalled();
  });

  it('still shows everything when the phone asks for reduced motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await show('task-izmir-bus');
    await act(async () => undefined);
    expect(screen.getByText('Found 2 options')).toBeTruthy();
    expect(screen.getAllByTestId('picture-bus', { includeHiddenElements: true })).toHaveLength(2);
  });

  it('tapping a found option, in the list, on the map or in the chat, opens it', async () => {
    const h = await show('task-kadikoy');
    expect(screen.getByTestId('place-map')).toBeTruthy();
    expect(screen.getByText('1.4 km · 18 min walk · 9 min by car')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('option-yeldegirmeni'));
    expect(h.onOpenOption).toHaveBeenLastCalledWith('yeldegirmeni');
    await fireEvent.press(screen.getByTestId('pin-bahariye'));
    expect(h.onOpenOption).toHaveBeenLastCalledWith('bahariye');
    await fireEvent.press(screen.getByRole('radio', { name: 'Chat' }));
    await fireEvent.press(screen.getByTestId('option-moda'));
    expect(h.onOpenOption).toHaveBeenLastCalledWith('moda');
  });
});
