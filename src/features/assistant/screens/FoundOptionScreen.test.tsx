import { fireEvent, render as rtlRender, screen, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { resetMockConfig, setMockDelay } from '@/services';
import { resetPlanMock, setPlanAutoAdvance } from '../data/plan.mock';
import { FoundOptionScreen } from './FoundOptionScreen';

const wrapper =
  (lang: 'en' | 'tr') =>
  ({ children }: { children: ReactNode }) => <I18nProvider initialLang={lang}>{children}</I18nProvider>;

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
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

async function open(taskId: string, optionId: string, lang: 'en' | 'tr' = 'en') {
  const onBack = jest.fn();
  await rtlRender(<FoundOptionScreen taskId={taskId} optionId={optionId} onBack={onBack} />, { wrapper: wrapper(lang) });
  await screen.findByTestId('option-detail');
  return onBack;
}

describe('A found option opens with pictures, facts, map, traffic and directions (demo feedback, 17 Dec)', () => {
  it('a flat shows its rooms, pictures to swipe, where it is and how to get there', async () => {
    await open('task-flat', 'flat-kizilay');
    expect(within(screen.getByTestId('option-detail')).getByText('2+1 near Kızılay, 90 m²')).toBeTruthy();
    expect(screen.getByText('Rooms')).toBeTruthy();
    expect(screen.getByText('90 m²')).toBeTruthy();
    expect(screen.getByTestId('photo-gallery')).toBeTruthy();
    expect(screen.getByLabelText('Living room, 1 / 4')).toBeTruthy();
    expect(screen.getByTestId('place-map')).toBeTruthy();
    expect(screen.getByTestId('traffic-legend')).toBeTruthy();
    expect(screen.getByText('0.4 km')).toBeTruthy();
    expect(screen.getByText('4 min walk')).toBeTruthy();
    expect(screen.getByTestId('directions')).toBeTruthy();
    expect(screen.getByText('Rental flat listings · demo data')).toBeTruthy();
    expect(screen.getByText('1 of 3')).toBeTruthy();
  });

  it('the way there is drawn on the map, coloured by traffic', async () => {
    await open('task-kadikoy', 'bahariye');
    await fireEvent(screen.getByTestId('place-map'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 230 } } });
    expect(screen.getAllByTestId('route-heavy').length).toBeGreaterThan(0);
    expect(screen.getByTestId('traffic-now')).toBeTruthy();
    expect(within(screen.getByTestId('traffic-now')).getByText('Heavy traffic')).toBeTruthy();
  });

  it('moves between the alternatives with next, previous, the other cards and the pins', async () => {
    await open('task-kadikoy', 'moda');
    expect(within(screen.getByTestId('option-detail')).getByText('Moda Teras Mutfak')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('option-next'));
    expect(await screen.findByText('2 of 3')).toBeTruthy();
    expect(screen.getByText('Quiet corner table · 4.3 ★')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('option-prev'));
    expect(await screen.findByText('1 of 3')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('option-bahariye'));
    expect(await screen.findByText('3 of 3')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pin-moda'));
    expect(await screen.findByText('1 of 3')).toBeTruthy();
  });

  it('a hotel shows its room and board, in Turkish too', async () => {
    await open('demo', 'kervan', 'tr');
    expect(within(screen.getByTestId('option-detail')).getByText('Lara Kervan Otel')).toBeTruthy();
    expect(screen.getByText('Pansiyon')).toBeTruthy();
    expect(screen.getByText('Kahvaltı dahil')).toBeTruthy();
    expect(screen.getByText('Yol tarifi')).toBeTruthy();
    expect(screen.getByText('En uygun')).toBeTruthy();
    expect(screen.getByText('Beemy önce bunu seçerdi, çünkü isteğine en çok bu uyuyor.')).toBeTruthy();
  });

  it('the picture arrows move through the pictures', async () => {
    await open('task-flat', 'flat-kizilay');
    expect(screen.queryByTestId('photo-prev')).toBeNull();
    await fireEvent.press(screen.getByTestId('photo-next'));
    expect(screen.getByText('2 / 4')).toBeTruthy();
  });

  it('an option that is no longer in the plan says so and goes back', async () => {
    const onBack = jest.fn();
    await rtlRender(<FoundOptionScreen taskId="task-flat" optionId="gone" onBack={onBack} />, { wrapper: wrapper('en') });
    await screen.findByText("This option isn't in the plan anymore.");
    await fireEvent.press(screen.getAllByRole('button', { name: 'Back to the plan' })[0]);
    expect(onBack).toHaveBeenCalled();
  });
});
