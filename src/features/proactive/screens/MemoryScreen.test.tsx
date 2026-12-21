import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/components';
import { I18nProvider } from '@/i18n';
import { AppProvider } from '@/features/start-profile/app-context';
import { createMemoryBackend, setStorageBackend } from '@/storage/settings';
import { guessRegion, readFacts, resetMemory } from '../data/memory';
import { MemoryScreen } from './MemoryScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@/features/start-profile/components/BeemyIllustration', () => ({ BeemyIllustration: () => null }));

const wrap = (ui: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <I18nProvider initialLang="tr"><AppProvider><ToastProvider>{ui}</ToastProvider></AppProvider></I18nProvider>
  </SafeAreaProvider>
);

beforeEach(() => {
  setStorageBackend(createMemoryBackend());
  resetMemory();
});

it('v5.3 · what Beemy knows: tap a Beemy to see it and where it came from, fix it, or make Beemy forget it', async () => {
  await render(wrap(<MemoryScreen />));
  expect(screen.getByText('Senin hakkında bildiklerim')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('memory-node-height'));
  expect(screen.getByText('168 cm')).toBeTruthy();
  expect(screen.getByText('Nereden: Sen söyledin')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('memory-fix'));
  await act(async () => { fireEvent.changeText(screen.getByTestId('memory-edit-input'), '170 cm'); });
  await fireEvent.press(screen.getByTestId('memory-save'));
  expect(screen.getByText('170 cm')).toBeTruthy();
  expect(screen.getByText('Nereden: Sen düzelttin')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('memory-forget'));
  expect(screen.queryByTestId('memory-node-height')).toBeNull();
  expect(readFacts().some((f) => f.id === 'height')).toBe(false);
});

it('v5.4 · teaching Beemy is just typing a sentence; it finds the region itself, and a region lists what is in it', async () => {
  await render(wrap(<MemoryScreen />));
  const before = readFacts().length;
  await act(async () => { fireEvent.changeText(screen.getByTestId('memory-teach-input'), 'Kahveyi şekersiz içerim'); });
  await act(async () => { fireEvent(screen.getByTestId('memory-teach-input'), 'submitEditing'); });
  expect(readFacts()).toHaveLength(before + 1);
  const mine = readFacts()[readFacts().length - 1];
  expect(mine.region).toBe('habits');
  expect(screen.getByTestId(`memory-node-${mine.id}`)).toBeTruthy();
  expect(guessRegion('Annemin doğum günü 12 Mart')).toBe('people');
  expect(guessRegion('Tatil bütçem 20.000 TL')).toBe('money');
  await fireEvent.press(screen.getByTestId('memory-region-habits'));
  expect(screen.getByText('Kahveyi şekersiz içerim')).toBeTruthy();
});
