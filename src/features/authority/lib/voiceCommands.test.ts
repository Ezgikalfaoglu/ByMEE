import { isApproveCommand } from './voiceCommands';

describe('approve by voice (BM-021)', () => {
  it('accepts "yes, send it" and Turkish forms', () => {
    expect(isApproveCommand('yes, send it', 'send')).toBe(true);
    expect(isApproveCommand('Yes', 'book')).toBe(true);
    expect(isApproveCommand('evet gönder', 'send')).toBe(true);
    expect(isApproveCommand('book it', 'book')).toBe(true);
  });

  it('ignores other speech', () => {
    expect(isApproveCommand('', 'send')).toBe(false);
    expect(isApproveCommand('find a table for four', 'send')).toBe(false);
    expect(isApproveCommand('send it', 'book')).toBe(false);
  });
});
