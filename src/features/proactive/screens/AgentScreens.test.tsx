import { fireEvent, render, screen } from '@testing-library/react-native';
import { resetExecutor } from '@/execution/executor';
import { resetMode } from '@/execution/mode';
import { resetActionsMock } from '@/features/authority/data/actions.mock';
import { resetPersonalization } from '@/features/start-profile/data/personalization';
import { AgentCard } from '../components/AgentParts';
import { readAgent, resetVacationAgent, restartVacationAgent } from '../data/vacation';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/features/start-profile/components/BeemyIllustration', () => ({ BeemyIllustration: () => null }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { router } = require('expo-router') as { router: { push: jest.Mock } };

beforeEach(() => {
  resetMode();
  resetExecutor();
  resetActionsMock();
  resetPersonalization();
  resetVacationAgent();
  router.push.mockClear();
});

it('09 · while Beemy works the card shows what it is doing; then one decision that opens the choice', async () => {
  await render(<AgentCard agent={readAgent()} tr />);
  expect(screen.getByTestId('agent-working')).toBeTruthy();
  expect(screen.getByText('Şu an çalışıyorum')).toBeTruthy();

  await restartVacationAgent({ instant: true });
  await screen.rerender(<AgentCard agent={readAgent()} tr />);
  expect(screen.getByText('Mavi Koy Butik Otel')).toBeTruthy();
  expect(screen.getByText('Tek kararın kaldı')).toBeTruthy();
  expect(screen.getByText('Fiyat ₺1.200 düştü')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('agent-ready'));
  expect(router.push).toHaveBeenCalledWith('/plan/decide');
});
