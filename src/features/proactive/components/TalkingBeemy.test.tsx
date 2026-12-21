import { act, render } from '@testing-library/react-native';
import { quiet, say } from '../speech';
import { TalkingBeemy } from './TalkingBeemy';

jest.mock('@/features/start-profile/components/BeemyIllustration', () => ({ BeemyIllustration: () => null }));
// The voice keeps talking until it is stopped.
let mockFinish: () => void = () => {};
jest.mock('@/voice/speak', () => ({
  speak: jest.fn(() => new Promise<void>((r) => { mockFinish = r; })),
  speakAll: jest.fn(() => new Promise<void>((r) => { mockFinish = r; })),
  stopSpeaking: jest.fn(async () => mockFinish()),
}));

it('Beemy moves its mouth while it talks and rests it when quiet', async () => {
  jest.useFakeTimers();
  const view = await render(<TalkingBeemy width={190} />);
  expect(view.getByTestId('beemy-quiet')).toBeTruthy();
  expect(view.queryByTestId(/beemy-mouth-/)).toBeNull();
  await act(async () => {
    void say('Haziran tatilin hazır.', true);
  });
  const shapes = new Set<string>();
  for (let i = 0; i < 20; i++) {
    await act(async () => {
      jest.advanceTimersByTime(60);
    });
    expect(view.getByTestId('beemy-talking')).toBeTruthy();
    view.queryAllByTestId(/beemy-mouth-m[1-4]/).forEach((n) => shapes.add(String(n.props.testID)));
  }
  expect(shapes.size).toBeGreaterThanOrEqual(2);
  await act(async () => {
    await quiet();
  });
  expect(view.getByTestId('beemy-quiet')).toBeTruthy();
  expect(view.queryByTestId(/beemy-mouth-/)).toBeNull();
  await view.unmount();
  jest.useRealTimers();
});
