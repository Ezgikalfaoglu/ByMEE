import 'react-native-gesture-handler/jestSetup';
import { render as rtlRender, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { approveNow, proposeNow, resetExecutor, resetLog } from '@/execution';
import { resetMockConfig, setMockDelay } from '@/services';
import type { SpeechEngine, SpeechEngineListeners, SpeechResult } from '@/voice';
import { sampleHistoryRaw, resetChatMock } from '@/features/assistant/data/chat.mock';
import { AGENT_LABELS, STEP_AGENT_LABELS, resetPlanMock, samplePlanRaw } from '@/features/assistant/data/plan.mock';
import { resetTaskMock, sampleTaskRaw as sampleTaskDefinitionRaw } from '@/features/assistant/data/task.mock';
import { AgentsScreen } from '@/features/assistant/screens/AgentsScreen';
import { LivePlanScreen } from '@/features/assistant/screens/LivePlanScreen';
import { TaskSummaryScreen } from '@/features/assistant/screens/TaskSummaryScreen';
import { TypeModeScreen } from '@/features/assistant/screens/TypeModeScreen';
import {
  registerRequest,
  resetActionsMock,
  sampleBookingAction,
  sampleBookingRequestRaw,
  samplePaymentRequestRaw,
  sampleRequestRaw,
  sampleShareRequestRaw,
} from '../data/actions.mock';
import { resetAuthorityMock, sampleTaskRaw } from '../data/authority.mock';
import { resetBlockersMock, sampleBlockersRaw } from '../data/blockers.mock';
import { resetLearned } from '../data/learned.mock';
import { resetLogMock, sampleEntriesRaw } from '../data/log.mock';
import { sampleLimitContextRaw } from '../data/limit.mock';
import { resetQuestionsMock, sampleQuestionRaw } from '../data/questions.mock';
import { resetReplanMock, sampleChangeRaw } from '../data/replan.mock';
import { LEARNED_TEXT, RESULT_SAMPLE, resetResultMock } from '../data/result.mock';
import { otherTasks, resetStopMock } from '../data/stop.mock';
import { englishOnly } from '../lib/localize';
import { ActivityLogScreen } from './ActivityLogScreen';
import { ApprovalBeforeActionScreen } from './ApprovalBeforeActionScreen';
import { AuthorityScreen } from './AuthorityScreen';
import { DataSharingApprovalScreen } from './DataSharingApprovalScreen';
import { EmergencyStopScreen } from './EmergencyStopScreen';
import { LogEntryDetailsScreen } from './LogEntryDetailsScreen';
import { NewLimitScreen } from './NewLimitScreen';
import { NoValidOptionScreen } from './NoValidOptionScreen';
import { PaymentApprovalScreen } from './PaymentApprovalScreen';
import { PlanChangedScreen } from './PlanChangedScreen';
import { TaskCompletedScreen } from './TaskCompletedScreen';
import { VoiceQuestionScreen } from './VoiceQuestionScreen';

/**
 * Ezgi's fix "Turkish sample data": in Turkish mode no English sample text may
 * be left on screens 19, 21–23 and 35–44. Every screen is rendered with the app
 * in Turkish and every text on it is compared with the English sample texts.
 */

const TurkishWrapper = ({ children }: { children: ReactNode }) => <I18nProvider initialLang="tr">{children}</I18nProvider>;
const render: typeof rtlRender = (ui, options) => rtlRender(ui, { wrapper: TurkishWrapper, ...options });

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Feather: Icon, Ionicons: Icon, MaterialCommunityIcons: Icon };
});
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(), isSpeakingAsync: jest.fn(async () => false) }), { virtual: true });
jest.mock(
  'expo-audio',
  () => ({
    getRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
    requestRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  }),
  { virtual: true },
);

/** A speech engine that never hears anything (39 needs one). */
class SilentEngine implements SpeechEngine {
  readonly name = 'silent';
  async start(_l: SpeechEngineListeners) {}
  pause() {}
  resume() {}
  async stop(): Promise<SpeechResult> {
    return { transcript: '', language: 'tr' };
  }
  cancel() {}
}

/** Every English sample text that has a different Turkish text. */
const ENGLISH = englishOnly(
  sampleHistoryRaw,
  sampleTaskDefinitionRaw,
  samplePlanRaw,
  STEP_AGENT_LABELS,
  AGENT_LABELS,
  sampleTaskRaw,
  sampleRequestRaw,
  samplePaymentRequestRaw,
  sampleShareRequestRaw,
  sampleBookingRequestRaw,
  sampleQuestionRaw,
  otherTasks,
  sampleBlockersRaw,
  sampleChangeRaw,
  sampleLimitContextRaw,
  RESULT_SAMPLE,
  LEARNED_TEXT,
  sampleEntriesRaw(),
);

/** All texts on the screen right now. */
function texts(): string[] {
  const found: string[] = [];
  const visit = (node: unknown) => {
    if (node === null || node === undefined) return;
    if (typeof node === 'string') {
      found.push(node);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const children = (node as { children?: unknown }).children;
    if (children) visit(children);
  };
  visit(screen.toJSON());
  return found;
}

/** English sample texts that are still on the screen. */
function englishLeft(): string[] {
  const shown = texts().join('\n');
  return ENGLISH.filter((en) => shown.includes(en));
}

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetAuthorityMock();
  resetExecutor();
  resetLog();
  resetActionsMock();
  resetPlanMock();
  resetTaskMock();
  resetChatMock();
  resetQuestionsMock();
  resetStopMock();
  resetBlockersMock();
  resetReplanMock();
  resetResultMock();
  resetLearned();
  resetLogMock();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

describe('Turkish sample data (TR mode, no English sample text left)', () => {
  it('the list of English sample texts is not empty (the test checks something)', () => {
    expect(ENGLISH.length).toBeGreaterThan(60);
    expect(ENGLISH).toEqual(expect.arrayContaining(['Antalya trip', 'Window or aisle?', 'Bus to İzmir']));
  });

  it('19 Type mode', async () => {
    await render(<TypeModeScreen chatId="demo" onBack={jest.fn()} onMic={jest.fn()} onNeedsApproval={jest.fn()} onBooked={jest.fn()} />);
    await screen.findByText('Cuma akşamı İzmir için ucuz bir otobüs bul');
    expect(screen.getByText('Kamil Koç · Cum 18:30')).toBeTruthy();
    expect(englishLeft()).toEqual([]);
  });

  it('21 Task summary', async () => {
    await render(<TaskSummaryScreen taskId="demo" onStart={jest.fn()} onCorrectByVoice={jest.fn()} onBack={jest.fn()} />);
    await screen.findByText("Antalya'da hafta sonu");
    expect(englishLeft()).toEqual([]);
  });

  it('22 Live plan', async () => {
    await render(
      <LivePlanScreen
        taskId="demo"
        pollIntervalMs={100000}
        onBack={jest.fn()}
        onAgents={jest.fn()}
        onApprove={jest.fn()}
        onLogEntry={jest.fn()}
        onChangePlan={jest.fn()}
        onStop={jest.fn()}
        onCompleted={jest.fn()}
        onPlanChanged={jest.fn()}
      />,
    );
    await screen.findByText('Tarihler ve bütçe anlaşıldı');
    expect(screen.getByText('Takvim ajanı · 09:12')).toBeTruthy();
    expect(englishLeft()).toEqual([]);
  });

  it('23 Agents', async () => {
    await render(<AgentsScreen taskId="demo" onBack={jest.fn()} onAgentPress={jest.fn()} />);
    await screen.findByTestId('limits-card');
    expect(screen.getAllByText('Seni bekliyor').length).toBeGreaterThan(0);
    expect(englishLeft()).toEqual([]);
  });

  it('35 Authority setup', async () => {
    await render(<AuthorityScreen taskId="demo" onSaved={jest.fn()} onBack={jest.fn()} />);
    await screen.findByText('Antalya gezisi');
    expect(englishLeft()).toEqual([]);
  });

  it('36 Approval before action', async () => {
    await render(<ApprovalBeforeActionScreen actionId="act-demo" onApproved={jest.fn()} onChange={jest.fn()} onCancelled={jest.fn()} onBack={jest.fn()} listenForVoice={false} />);
    await screen.findByText("Acme Software'e başvuru");
    expect(englishLeft()).toEqual([]);
  });

  it('37 Payment approval', async () => {
    await render(<PaymentApprovalScreen actionId="pay-demo" onPaid={jest.fn()} onCancelled={jest.fn()} />);
    await screen.findByText('İzmir otobüsü · Kamil Koç');
    expect(screen.getByText('14 · cam kenarı')).toBeTruthy();
    expect(englishLeft()).toEqual([]);
  });

  it('38 Data sharing approval', async () => {
    await render(<DataSharingApprovalScreen actionId="share-demo" onShared={jest.fn()} onCancelled={jest.fn()} />);
    await screen.findByTestId('share-list');
    expect(screen.getByText('Ev adresi')).toBeTruthy();
    expect(englishLeft()).toEqual([]);
  });

  it('39 Voice question', async () => {
    await render(<VoiceQuestionScreen taskId="demo" onAnswered={jest.fn()} onClose={jest.fn()} offerToRemember={false} engine={new SilentEngine()} />);
    await screen.findByText('Cam kenarı mı koridor mu?');
    expect(englishLeft()).toEqual([]);
  });

  it('40 Emergency stop', async () => {
    await render(<EmergencyStopScreen taskId="demo" onCancel={jest.fn()} onDone={jest.fn()} />);
    await screen.findByTestId('will-stop');
    expect(screen.getByText('Fiyat takibi')).toBeTruthy();
    expect(englishLeft()).toEqual([]);
  });

  it('41 Plan changed', async () => {
    await render(<PlanChangedScreen taskId="demo" onBack={jest.fn()} onAccepted={jest.fn()} onShowOthers={jest.fn()} />);
    await screen.findByText('Havayolun TK 2412 uçuşunu iptal etti.');
    expect(englishLeft()).toEqual([]);
  });

  it('42 No valid option', async () => {
    await render(<NoValidOptionScreen taskId="demo" onBack={jest.fn()} onTried={jest.fn()} onStopped={jest.fn()} onNeedsLimit={jest.fn()} />);
    await screen.findByText("Kadıköy'de akşam yemeği");
    expect(englishLeft()).toEqual([]);
  });

  it('43 New limit (sample and from a payment)', async () => {
    await render(<NewLimitScreen taskId="izmir-bus" onSet={jest.fn()} onKeep={jest.fn()} />);
    await screen.findByText('İzmir otobüsü');
    expect(englishLeft()).toEqual([]);
    await screen.unmount();

    registerRequest(samplePaymentRequestRaw, { ...sampleBookingAction, id: 'pay-demo', type: 'pay', amount: 650 });
    await render(<NewLimitScreen taskId="izmir-bus" actionId="pay-demo" onSet={jest.fn()} onKeep={jest.fn()} />);
    await screen.findByText('İzmir otobüsü');
    expect(englishLeft()).toEqual([]);
  });

  it('45 Activity log', async () => {
    await render(<ActivityLogScreen onEntry={jest.fn()} pollIntervalMs={100000} />);
    await screen.findByText('Lara Kervan Otel ayırtıldı');
    expect(screen.getAllByText(/sesle onayladın/).length).toBeGreaterThan(0);
    expect(englishLeft()).toEqual([]);
  });

  it('46 Log entry details (approved and blocked)', async () => {
    await render(<LogEntryDetailsScreen entryId="sample-booked" onBack={jest.fn()} onCancelBooking={jest.fn()} />);
    await screen.findByText('Sen · sesle');
    expect(englishLeft()).toEqual([]);
    await screen.unmount();
    await render(<LogEntryDetailsScreen entryId="sample-phishing" onBack={jest.fn()} onCancelBooking={jest.fn()} />);
    await screen.findByText('Oltalama bağlantıları her zaman engellenir');
    expect(englishLeft()).toEqual([]);
  });

  it('44 Task completed', async () => {
    proposeNow(sampleBookingAction);
    approveNow('book-demo', 'tap');
    await render(<TaskCompletedScreen taskId="demo" onNotVerified={jest.fn()} onSeeLog={jest.fn()} onHome={jest.fn()} />);
    await waitFor(() => expect(screen.getByText('12–15 Haz · 3 gece · 2 yetişkin')).toBeTruthy());
    expect(englishLeft()).toEqual([]);
  });
});
