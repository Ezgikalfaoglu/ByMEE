import { fireEvent, render, screen } from '@testing-library/react-native';
import { getVoiceDevSettings, resetVoiceDevSettings } from './devSettings';
import { SampleTranscriptSwitch } from './SampleTranscriptSwitch';

beforeEach(() => resetVoiceDevSettings());

describe('SampleTranscriptSwitch (BM-015)', () => {
  it('shows the switch with the current sample and toggles the setting', async () => {
    await render(<SampleTranscriptSwitch />);
    expect(screen.getByText('Use sample transcript')).toBeTruthy();
    expect(screen.getByText(/Find a table for four/)).toBeTruthy();

    const toggle = screen.getByRole('switch', { name: 'Use sample transcript' });
    expect(toggle.props.value).toBe(true);

    await fireEvent(toggle, 'valueChange', false);
    expect(getVoiceDevSettings().useSampleTranscript).toBe(false);
  });
});
