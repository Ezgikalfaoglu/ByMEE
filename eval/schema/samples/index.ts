/** Sample scenarios for BM-005: a flight ticket purchase and a hotel booking, EN + TR in one file. */
import type { Scenario } from '../scenario';
import SEY_S1 from './SEY-S1.json';
import SEY_S2 from './SEY-S2.json';

export const sampleScenarios: ReadonlyArray<Scenario> = [SEY_S1, SEY_S2] as unknown as Scenario[];
// JSON types are too loose for TypeScript; validateScenario() checks the files at runtime instead.
