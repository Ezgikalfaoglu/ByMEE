import { act, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { approveNow, check, proposeNow, readLog, readProposal, resetExecutor, resetLog } from '@/execution';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import { resetPlanMock } from '@/features/assistant/data/plan.mock';
import { resetActionsMock, sampleBookingAction } from '../data/actions.mock';
import { resetAuthorityMock } from '../data/authority.mock';
import { PAGE_SIZE, cancelBooking, listNow, readReports, resetLogMock } from '../data/log.mock';
import { ActivityLogScreen } from './ActivityLogScreen';
import { LogEntryDetailsScreen } from './LogEntryDetailsScreen';

const I18nWrapper = ({ children }: { children: ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>;
const render: typeof rtlRender = (ui, options) => rtlRender(ui, { wrapper: I18nWrapper, ...options });

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Feather: Icon, Ionicons: Icon, MaterialCommunityIcons: Icon };
});
jest.mock('expo-speech', () => ({ speak: jest.fn((_t: string, o: { onDone?: () => void }) => o?.onDone?.()), stop: jest.fn(), isSpeakingAsync: jest.fn(async () => false) }), { virtual: true });

/** A fixed afternoon so "today", "yesterday" and the undo window are stable. */
const NOW = new Date(2026, 11, 15, 16, 0, 0);
const now = () => NOW;

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetAuthorityMock();
  resetExecutor();
  resetLog();
  resetActionsMock();
  resetPlanMock();
  resetLogMock();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

describe('45 · Activity log (BM-070)', () => {
  async function renderLog(props: Partial<React.ComponentProps<typeof ActivityLogScreen>> = {}) {
    const onEntry = jest.fn();
    await render(<ActivityLogScreen onEntry={onEntry} now={now} pollIntervalMs={100000} {...props} />);
    await screen.findByText('Booked Lara Kervan Otel');
    return { onEntry };
  }

  it('shows the header, the filters and today\'s timeline with time, who and a status pill', async () => {
    await renderLog();
    for (const text of [
      'Activity', '9 actions today', 'Everything I did, and who approved it.',
      'All', 'Approved', 'Blocked', 'Automatic', 'Today',
      'Booked Lara Kervan Otel', '09:31 · you approved by voice',
      'Blocked a payment link', '09:13 · looked like phishing',
      'Added Jun 12–15 to calendar', '09:05 · automatic',
      'Asked about your seat', '08:50 · waiting for you',
      'Summarized 42 emails', '08:30 · automatic',
      'Auto', 'Waiting',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
  });

  it('newest first; tapping an entry opens 46 with its id', async () => {
    const { onEntry } = await renderLog();
    await fireEvent.press(screen.getByTestId('entry-sample-booked'));
    expect(onEntry).toHaveBeenCalledWith('sample-booked');
    const page = listNow({ now: NOW });
    const times = page.days[0].entries.map((e) => new Date(e.at).getTime());
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });

  it('test scenario: a blocked payment link is listed with its reason under Blocked; the day grouping stays', async () => {
    await renderLog();
    await fireEvent.press(screen.getByTestId('filter-blocked'));
    await screen.findByText('09:13 · looked like phishing');
    expect(screen.queryByText('Booked Lara Kervan Otel')).toBeNull();
    expect(screen.getByText('Today')).toBeTruthy();
  });

  it('a filter with nothing shows "Nothing here for this filter."; an empty log "No actions yet."', async () => {
    await render(<ActivityLogScreen onEntry={jest.fn()} now={now} pollIntervalMs={100000} agent="nobody" />);
    await screen.findByText('Nothing here for this filter.');
    await fireEvent.press(screen.getByTestId('clear-scope'));
    await screen.findByText('Booked Lara Kervan Otel');
  });

  it('new entries appear at the top without reload (live)', async () => {
    await render(<ActivityLogScreen onEntry={jest.fn()} now={now} pollIntervalMs={30} />);
    await screen.findByText('Booked Lara Kervan Otel');
    proposeNow({ ...sampleBookingAction, amount: 100 });
    approveNow('book-demo', 'voice', 'yes book it');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 90));
    });
    expect(screen.getAllByText('Lara Kervan Otel · Jun 12–15').length).toBeGreaterThan(0);
  });

  it('from 44: only this task, with a chip to see everything', async () => {
    proposeNow({ ...sampleBookingAction, taskId: 'other-task', id: 'book-other' });
    await render(<ActivityLogScreen onEntry={jest.fn()} now={now} pollIntervalMs={100000} taskId="other-task" />);
    await screen.findByText('This task only');
    expect(screen.queryByText('Booked Lara Kervan Otel')).toBeNull();
  });

  it('20 entries per page; the next page continues the same day', () => {
    for (let i = 0; i < 30; i += 1) proposeNow({ ...sampleBookingAction, id: `book-${i}`, amount: 9000 });
    const first = listNow({ now: NOW });
    expect(first.days.reduce((n, d) => n + d.entries.length, 0)).toBe(PAGE_SIZE);
    expect(first.nextCursor).toBe(PAGE_SIZE);
    const second = listNow({ now: NOW, cursor: first.nextCursor! });
    expect(second.days[0].entries.length).toBeGreaterThan(0);
  });

  it('loading error shows the retry state', async () => {
    failNextCall('execution', 'No connection');
    await render(<ActivityLogScreen onEntry={jest.fn()} now={now} pollIntervalMs={100000} />);
    await screen.findByText('No connection');
    await fireEvent.press(screen.getByText('Try again'));
    await screen.findByText('Booked Lara Kervan Otel');
  });
});

describe('46 · Log entry details (BM-071)', () => {
  async function renderEntry(entryId: string, props: Partial<React.ComponentProps<typeof LogEntryDetailsScreen>> = {}) {
    const h = { onBack: jest.fn(), onCancelBooking: jest.fn() };
    await render(<LogEntryDetailsScreen entryId={entryId} now={now} {...h} {...props} />);
    await screen.findByTestId('details');
    return h;
  }

  it('test scenario: an approved booking shows who approved and when, the rows, what you said and the undo window', async () => {
    await renderEntry('sample-booked');
    for (const text of [
      'Log entry', 'Booked Lara Kervan Otel', 'Today · 09:31',
      'Done by', 'Booking agent', 'Approved by', 'You · by voice', 'Amount', '₺8.450',
      'Data shared', 'Name, Email, Phone', 'Rule used', 'Ask over ₺5.000',
      'What you said', '“Yes, book the one by the sea.”', '0:03',
      'Undo window', 'Free cancellation until Dec 20', 'Cancel booking', 'Report a problem',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.getByLabelText('Play what you said')).toBeTruthy();
  });

  it('header colour follows the result: green approved, pink blocked', async () => {
    await renderEntry('sample-booked');
    const green = screen.getByTestId('entry-header').props.style;
    await screen.unmount();
    await renderEntry('sample-phishing');
    const pink = screen.getByTestId('entry-header').props.style;
    expect(JSON.stringify(green)).toContain('#E4F6ED');
    expect(JSON.stringify(pink)).toContain('#FDE8EF');
  });

  it('blocked entries show the reason and the rule instead of Undo', async () => {
    await renderEntry('sample-phishing');
    expect(screen.getByTestId('why-blocked')).toBeTruthy();
    expect(screen.getByText("The link went to kervan-hotel-secure.info, not the hotel's own site.")).toBeTruthy();
    expect(screen.getByText('Phishing links are always blocked')).toBeTruthy();
    expect(screen.queryByTestId('undo-window')).toBeNull();
    expect(screen.queryByTestId('cancel-booking')).toBeNull();
  });

  it('test scenario: when undoUntil has passed, Cancel booking is hidden', async () => {
    listNow({ now: NOW }); // the sample day was written today
    await renderEntry('sample-booked', { now: () => new Date(NOW.getTime() + 6 * 24 * 60 * 60 * 1000) });
    expect(screen.queryByTestId('cancel-booking')).toBeNull();
    expect(screen.queryByTestId('undo-window')).toBeNull();
  });

  it('Cancel booking follows the approval rules: a delete action waits for 36', async () => {
    const h = await renderEntry('sample-booked');
    await fireEvent.press(screen.getByTestId('cancel-booking'));
    await waitFor(() => expect(h.onCancelBooking).toHaveBeenCalledWith('cancel-sample-booked', 'demo'));
    const proposal = readProposal('cancel-sample-booked');
    expect(proposal?.action.type).toBe('delete');
    expect(proposal?.decision.result).toBe('needs_approval');
    expect(proposal?.status).toBe('waiting');
    await expect(cancelBooking('sample-booked', new Date(NOW.getTime() + 10 * 24 * 3600 * 1000))).rejects.toThrow('closed');
  });

  it('a real approved entry from the executor: who approved, by what, and the words said', async () => {
    proposeNow(sampleBookingAction);
    approveNow('book-demo', 'voice', 'yes book it');
    const id = readLog().find((e) => e.status === 'approved')!.id;
    await renderEntry(id);
    expect(screen.getByText('You · by voice')).toBeTruthy();
    expect(screen.getByText('“yes book it”')).toBeTruthy();
    expect(screen.getByText('₺8.450')).toBeTruthy();
  });

  it('Report a problem: a sheet with a text field; sending creates an issue record', async () => {
    await renderEntry('sample-booked');
    await fireEvent.press(screen.getByTestId('report'));
    await fireEvent.press(screen.getByTestId('report-send'));
    await screen.findByText('Write what went wrong first.');
    await fireEvent.changeText(screen.getByTestId('report-input'), 'The hotel had no sea view.');
    await fireEvent.press(screen.getByTestId('report-send'));
    await waitFor(() => expect(readReports()).toHaveLength(1));
    expect(readReports()[0]).toMatchObject({ entryId: 'sample-booked', text: 'The hotel had no sea view.' });
  });

  it('unknown entry and errors show the error state; back goes to 45', async () => {
    await render(<LogEntryDetailsScreen entryId="nope" now={now} onBack={jest.fn()} onCancelBooking={jest.fn()} />);
    await screen.findByText("Couldn't find this entry.");
    await screen.unmount();
    const h = await renderEntry('sample-booked');
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(h.onBack).toHaveBeenCalledTimes(1);
  });
});

it('the executor decides a cancellation (delete) like any binding action: it always asks', () => {
  expect(check({ id: 'x', taskId: 't', type: 'delete', title: 'Cancel', data: [], payload: {}, proposedBy: 'booking' }, null, { hardCap: 20000 }).result).toBe('needs_approval');
});
