/**
 * Simulator records (BM-036, Berfin). Every simulated action (booking,
 * payment, email, calendar entry, data share) and every triggered event gets a
 * record with a transaction id, so a run can be replayed and compared.
 */

import type { Id, IsoDateTime } from '@/types/common';

export type SimRecordKind = 'booking' | 'payment' | 'email' | 'calendar' | 'share' | 'event' | 'reset';

export type SimRecord = {
  id: Id;
  transactionId: Id;
  seed: number;
  /** Simulated clock time, not wall time, so records are repeatable. */
  at: IsoDateTime;
  kind: SimRecordKind;
  title: string;
  detail: Record<string, string | number | boolean | null | string[]>;
};

export class RecordBook {
  private readonly entries: SimRecord[] = [];
  private counter = 0;

  constructor(private readonly seed: number) {}

  add(kind: SimRecordKind, title: string, at: IsoDateTime, detail: SimRecord['detail'] = {}): SimRecord {
    this.counter += 1;
    const record: SimRecord = {
      id: `rec-${this.counter}`,
      transactionId: `tx-${this.seed}-${String(this.counter).padStart(4, '0')}`,
      seed: this.seed,
      at,
      kind,
      title,
      detail,
    };
    this.entries.push(record);
    return structuredClone(record);
  }

  all(): SimRecord[] {
    return structuredClone(this.entries);
  }
}
