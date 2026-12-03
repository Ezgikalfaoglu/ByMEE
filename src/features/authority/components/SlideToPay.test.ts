import { COMPLETE_AT, KNOB, slideProgress } from './SlideToPay';

describe('slide to pay progress (BM-030)', () => {
  it('releasing halfway is not a payment', () => {
    expect(slideProgress(140, 358)).toBeLessThan(COMPLETE_AT);
  });
  it('a full slide reaches the end', () => {
    expect(slideProgress(358 - KNOB - 12, 358)).toBe(1);
    expect(slideProgress(400, 358)).toBe(1);
  });
  it('never goes below zero', () => {
    expect(slideProgress(-50, 358)).toBe(0);
  });
});
