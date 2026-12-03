import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import { readAuthorityLog, resetAuthorityMock, saveRule } from '../../authority/data/authority.mock';
import { createDefaultRule, setLimit } from '../../authority/lib/authority';
import { createTaskFromDraft, readTask, resetTaskMock, sampleTaskDefinition } from '../data/task.mock';
import { TaskSummaryScreen } from './TaskSummaryScreen';

// Every screen reads its texts through useI18n(); tests render in English.
const I18nWrapper = ({ children }: { children: ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>;
const render: typeof rtlRender = (ui, options) => rtlRender(ui, { wrapper: I18nWrapper, ...options });

// Jest cannot load the icon fonts; the icons are decorative.
jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Feather: Icon, Ionicons: Icon, MaterialCommunityIcons: Icon };
});

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetAuthorityMock();
  resetTaskMock();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

async function renderScreen(taskId = 'demo') {
  const onStart = jest.fn();
  const onCorrectByVoice = jest.fn();
  const onBack = jest.fn();
  await render(<TaskSummaryScreen taskId={taskId} onStart={onStart} onCorrectByVoice={onCorrectByVoice} onBack={onBack} />);
  await screen.findByText("Here's what I understood");
  return { onStart, onCorrectByVoice, onBack };
}

const startButton = () => screen.getByRole('button', { name: 'Looks good, start' });

describe('21 · Task summary (BM-020)', () => {
  it('shows every quoted text and the six rows from the task definition', async () => {
    await renderScreen();
    await screen.findByText('Weekend in Antalya');
    for (const text of [
      'New task',
      "Here's what I understood",
      'Goal', 'Weekend in Antalya',
      'When', 'Jun 12–15 · 3 nights',
      'Who', '2 adults',
      'Budget', 'Up to ₺12.000 total',
      'Must have', 'Sea view, free cancellation',
      'Avoid', 'Flights before 08:00',
      "I'll ask before paying anything over ₺5.000.",
      'Something wrong? Just say it, or tap a line to fix it.',
      'Looks good, start',
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: 'Goal, Weekend in Antalya' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Correct by voice' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
  });

  it('Looks good, start opens 35 when the task has no permission rule and logs the start', async () => {
    const { onStart } = await renderScreen();
    await screen.findByText('Weekend in Antalya');
    await fireEvent.press(startButton());
    await act(async () => {});

    expect(onStart).toHaveBeenCalledWith('authority', expect.objectContaining({ id: 'demo', status: 'running' }));
    expect(readTask('demo')?.status).toBe('running');
    expect(readAuthorityLog().map((e) => e.title)).toContain('Task started: Antalya trip');
  });

  it('opens 22 when a rule exists and the note shows the real limit', async () => {
    await saveRule(setLimit(createDefaultRule({ ...sampleTaskDefinition, shareRecipients: [], endsAt: null }, new Date()), 8000), 'Antalya trip');
    const { onStart } = await renderScreen();
    await screen.findByText('Weekend in Antalya');

    expect(screen.getByText("I'll ask before paying anything over ₺8.000.")).toBeTruthy();
    await fireEvent.press(startButton());
    await act(async () => {});
    expect(onStart).toHaveBeenCalledWith('plan', expect.objectContaining({ id: 'demo' }));
  });

  it('a missing budget is amber with its question and Start is disabled', async () => {
    const task = createTaskFromDraft({
      goal: 'Book a hotel in Antalya',
      when: '15–18 Dec',
      who: null,
      place: 'Antalya',
      budget: null,
      facts: [],
      transcript: 'Book a hotel in Antalya 15 to 18 December',
      language: 'en',
    });
    const { onStart } = await renderScreen(task.id);
    await screen.findByText("What's the budget?");

    expect(startButton().props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(startButton());
    expect(onStart).not.toHaveBeenCalled();
  });

  it('tap a row to edit it: the sheet saves the value and the row shows Edited', async () => {
    await renderScreen();
    await screen.findByText('Weekend in Antalya');

    await fireEvent.press(screen.getByTestId('row-Budget'));
    const field = await screen.findByLabelText('Budget');
    await fireEvent.changeText(field, 'Up to ₺9.000 total');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Up to ₺9.000 total');

    expect(screen.getByText('Edited')).toBeTruthy();
    expect(readTask('demo')?.edited).toEqual(['budget']);
  });

  it('answering the missing budget enables Start', async () => {
    const task = createTaskFromDraft({
      goal: 'Book a hotel in Antalya', when: '15–18 Dec', who: null, place: null, budget: null,
      facts: [], transcript: 'x y z', language: 'en',
    });
    await renderScreen(task.id);
    await screen.findByText("What's the budget?");

    await fireEvent.press(screen.getByTestId('row-Budget'));
    await fireEvent.changeText(await screen.findByLabelText('Budget'), '₺8.450');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('₺8.450');
    expect(startButton().props.accessibilityState.disabled).toBe(false);
  });

  it('the mic goes to 18 for a voice correction and Back returns to 18', async () => {
    const { onCorrectByVoice, onBack } = await renderScreen();
    await screen.findByText('Weekend in Antalya');
    await fireEvent.press(screen.getByRole('button', { name: 'Correct by voice' }));
    expect(onCorrectByVoice).toHaveBeenCalledWith(expect.objectContaining({ id: 'demo' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('shows the loading state, then the error state with retry', async () => {
    setMockDelay(50);
    failNextCall('tasks');
    await renderScreen();
    expect(screen.getByText('Loading…')).toBeTruthy();

    await screen.findByText('Bir şeyler ters gitti.');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('Weekend in Antalya');
  });

  it('a failed start shows the standard message and changes nothing', async () => {
    const { onStart } = await renderScreen();
    await screen.findByText('Weekend in Antalya');
    failNextCall('tasks', "That didn't work. Nothing was changed.");
    await fireEvent.press(startButton());
    await screen.findByText("That didn't work. Nothing was changed.");
    expect(onStart).not.toHaveBeenCalled();
    expect(readTask('demo')?.status).toBe('draft');
  });
});
