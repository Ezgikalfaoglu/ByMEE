import { fireEvent, render, screen } from '@testing-library/react-native';
import { resetExecutor } from '@/execution/executor';
import { resetMode } from '@/execution/mode';
import { resetActionsMock } from '@/features/authority/data/actions.mock';
import { resetPersonalization } from '@/features/start-profile/data/personalization';
import { AgentCard } from '../components/AgentParts';
import { readAgent, resetVacationAgent, restartVacationAgent, setMandate } from '../data/vacation';
import { resetBrief } from '../data/brief';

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
  resetBrief();
  setMandate({ on: false });
  router.push.mockClear();
});

it('09 · while Beemy works the card shows what it is doing; then one decision that opens the choice', async () => {
  await render(<AgentCard agent={readAgent()} tr />);
  expect(screen.getByTestId('agent-working')).toBeTruthy();
  expect(screen.getByText('Haziran tatilin için çalışıyorum')).toBeTruthy();

  await restartVacationAgent({ instant: true });
  await screen.rerender(<AgentCard agent={readAgent()} tr />);
  // One sentence and one button; the details are spoken (listen button).
  expect(screen.getByText('Mavi Koy Butik Otel, Kaş. Sana uygun, fiyatı da düştü.')).toBeTruthy();
  expect(screen.getByText('Tek kararın kaldı')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Beemy’yi dinle' })).toBeTruthy();
  await fireEvent.press(screen.getByTestId('agent-decide'));
  expect(router.push).toHaveBeenCalledWith('/plan/decide');
});

it('Beemy says it in a sentence a person would say, with the Turkish place suffix right', async () => {
  const { agentLine, inPlace } = jest.requireActual('../speech') as typeof import('../speech');
  expect([inPlace('Kaş'), inPlace('Bozcaada'), inPlace('İzmir'), inPlace('Ayvalık')]).toEqual(["Kaş'ta", "Bozcaada'da", "İzmir'de", "Ayvalık'ta"]);
  await restartVacationAgent({ instant: true });
  expect(agentLine(readAgent(), true)).toBe("Haziran tatilin hazır. Kaş'ta sana uygun bir otel buldum: Mavi Koy Butik Otel. Deniz manzaralı, ücretsiz iptal var, direkt uçuşla gidiyorsun. Fiyatı 1.200 lira düştü, toplam 12.200 lira. Onaylarsan rezerve edip takvimine eklerim.");
});
