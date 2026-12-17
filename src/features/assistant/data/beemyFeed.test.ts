import { resetMockConfig, setMockDelay } from '@/services';
import { getBeemyFeed } from './beemyFeed.mock';
import { getHistory, resetChatMock, sendMessage } from './chat.mock';

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetChatMock();
});

describe('Home · notes from Beemy (17 Dec)', () => {
  it('shows personal notes in English and Turkish, each opening its own chat', () => {
    const en = getBeemyFeed('en');
    expect(en.map((f) => f.title)).toEqual(['While you were away', 'Card spend this month', 'I checked your latest emails', 'Tomorrow']);
    expect(getBeemyFeed('tr').map((f) => f.title)).toEqual(['Sen yokken', 'Bu ayki kart harcaman', 'Son e-postalarına baktım', 'Yarın']);
    expect(new Set(en.map((f) => f.chatId)).size).toBe(4);
  });

  it('the chat starts with Beemy explaining the note and answers the quick replies', async () => {
    const [, , subscription] = getBeemyFeed('en');
    const { data } = await getHistory(subscription.chatId, 'en');
    expect(data).toHaveLength(1);
    expect(data[0].from).toBe('beemy');
    expect(data[0].text).toContain('StreamBox Premium');
    expect(data[0].quickReplies).toEqual(['Pause it', 'Keep it']);
    const { data: sent } = await sendMessage(subscription.chatId, 'Pause it', 'en');
    expect(sent.reply.text).toContain('Paused from December 20');
    const { data: tr } = await sendMessage(subscription.chatId, 'Durdur', 'tr');
    expect(tr.reply.text).toContain('durduruldu');
  });
});
