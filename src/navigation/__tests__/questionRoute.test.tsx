import { render } from '@testing-library/react-native';
import VoiceQuestionRoute from '../../../app/task/[id]/question';

const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, back: mockBack, canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: 'task-internship' }),
}));

let mockAnswered: (() => void) | undefined;
let mockClosed: (() => void) | undefined;
jest.mock('@/features/authority', () => ({
  VoiceQuestionScreen: (props: { onAnswered: () => void; onClose: () => void }) => {
    mockAnswered = props.onAnswered;
    mockClosed = props.onClose;
    return null;
  },
}));

beforeEach(() => {
  mockReplace.mockClear();
  mockBack.mockClear();
});

describe('39 · Voice question route (phone test, 17 Dec: Turkish CV led back to the Antalya card)', () => {
  it("after the answer, the task's own plan opens instead of going back", async () => {
    await render(<VoiceQuestionRoute />);
    mockAnswered!();
    expect(mockReplace).toHaveBeenCalledWith('/task/task-internship');
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('closing without an answer still goes back', async () => {
    await render(<VoiceQuestionRoute />);
    mockClosed!();
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
