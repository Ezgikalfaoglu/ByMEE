jest.mock(
  'expo-audio',
  () => ({ getRecordingPermissionsAsync: jest.fn(), requestRecordingPermissionsAsync: jest.fn() }),
  { virtual: true },
);

type Response = { status: string; granted: boolean };
const audio = jest.requireMock('expo-audio') as {
  getRecordingPermissionsAsync: jest.Mock<Promise<Response>, []>;
  requestRecordingPermissionsAsync: jest.Mock<Promise<Response>, []>;
};
const mockGet = audio.getRecordingPermissionsAsync;
const mockRequest = audio.requestRecordingPermissionsAsync;

import { resetVoiceDevSettings, setVoiceDevSettings } from './devSettings';
import { getMicPermission, requestMicPermission } from './permission';

beforeEach(() => {
  jest.clearAllMocks();
  resetVoiceDevSettings();
});

describe('microphone permission (BM-015)', () => {
  it('reports granted, denied and undetermined', async () => {
    mockGet.mockResolvedValueOnce({ status: 'granted', granted: true });
    expect(await getMicPermission()).toBe('granted');

    mockGet.mockResolvedValueOnce({ status: 'denied', granted: false });
    expect(await getMicPermission()).toBe('denied');

    mockGet.mockResolvedValueOnce({ status: 'undetermined', granted: false });
    expect(await getMicPermission()).toBe('undetermined');
  });

  it('asks the user only when permission is not granted yet', async () => {
    mockGet.mockResolvedValueOnce({ status: 'granted', granted: true });
    expect(await requestMicPermission()).toBe('granted');
    expect(mockRequest).not.toHaveBeenCalled();

    mockGet.mockResolvedValueOnce({ status: 'undetermined', granted: false });
    mockRequest.mockResolvedValueOnce({ status: 'denied', granted: false });
    expect(await requestMicPermission()).toBe('denied');
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('the dev setting simulates a denied microphone', async () => {
    setVoiceDevSettings({ simulateDeniedPermission: true });
    expect(await getMicPermission()).toBe('denied');
    expect(await requestMicPermission()).toBe('denied');
    expect(mockGet).not.toHaveBeenCalled();
  });
});
