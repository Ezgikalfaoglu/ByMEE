import { clock } from './runlog';

describe('51 · Run log view (BM-073)', () => {
  it('simulated time as mm:ss', () => {
    expect([clock(0), clock(9), clock(75)]).toEqual(['00:00', '00:09', '01:15']);
  });
});
