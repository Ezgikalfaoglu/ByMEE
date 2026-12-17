import { approveAction, resetActionsMock } from '@/features/authority/data/actions.mock';
import { resetExecutor } from '@/execution/executor';
import { resetMode } from '@/execution/mode';
import { getInbox, getReply, replyStatus, resetInboxMock, sendReply } from './inbox.mock';
import { addAnswerToCalendar, isAnswerAdded, resetSearchMock, searchNow } from './messageSearch.mock';

/** Eda's test, 17 Dec: what 29, 30 and 31 show after the approval on 36. */

beforeEach(() => {
  resetMode();
  resetExecutor();
  resetActionsMock();
  resetInboxMock();
  resetSearchMock();
});

it('30 → 36 → back: the reply counts as sent and 29 drops it (research mode)', async () => {
  const before = (await getInbox('tr')).data.needReply.length;
  const { data: load } = await getReply('mail-acme', 'formal', 'tr');
  const { data: outcome } = await sendReply(load!.draft, 'Salı 10:00 uygun, teşekkürler. Elif', 'tr');
  if (outcome.kind !== 'approve') throw new Error(`expected approve, got ${outcome.kind}`);
  expect(replyStatus('mail-acme')).toBe('waiting');
  expect((await getInbox('tr')).data.needReply).toHaveLength(before);

  await approveAction(outcome.actionId, 'tap');
  expect(replyStatus('mail-acme')).toBe('sent');
  expect((await getInbox('tr')).data.needReply.map((x) => x.mail.id)).not.toContain('mail-acme');
  expect((await getInbox('tr')).data.needReply).toHaveLength(before - 1);
});

it('31 → 36 → back: the answer counts as added', async () => {
  const answer = searchNow('When is my interview?', []).answer!;
  expect(isAnswerAdded(answer.mailId)).toBe(false);
  const { data } = await addAnswerToCalendar(answer, 'en', []);
  if (data.kind === 'approve') await approveAction(data.actionId, 'tap');
  expect(isAnswerAdded(answer.mailId)).toBe(true);
});
