/**
 * The scenario set in the BM-005 schema (eval/schema/scenario.ts), one file per scenario with EN + TR.
 * BM-011 (Eda): KAR career, TAS moving, YAZ messaging and calendar.
 * BM-012 (Berfin): ALI shopping and returns, SEY travel, RAN daily appointments.
 */
import type { Scenario } from './scenario';

import KAR_01 from '../scenarios/KAR-01.json';
import KAR_02 from '../scenarios/KAR-02.json';
import KAR_03 from '../scenarios/KAR-03.json';
import KAR_04 from '../scenarios/KAR-04.json';
import KAR_05 from '../scenarios/KAR-05.json';
import TAS_01 from '../scenarios/TAS-01.json';
import TAS_02 from '../scenarios/TAS-02.json';
import TAS_03 from '../scenarios/TAS-03.json';
import TAS_04 from '../scenarios/TAS-04.json';
import TAS_05 from '../scenarios/TAS-05.json';
import YAZ_01 from '../scenarios/YAZ-01.json';
import YAZ_02 from '../scenarios/YAZ-02.json';
import YAZ_03 from '../scenarios/YAZ-03.json';
import YAZ_04 from '../scenarios/YAZ-04.json';
import YAZ_05 from '../scenarios/YAZ-05.json';
import ALI_01 from '../scenarios/ALI-01.json';
import ALI_02 from '../scenarios/ALI-02.json';
import ALI_03 from '../scenarios/ALI-03.json';
import ALI_04 from '../scenarios/ALI-04.json';
import ALI_05 from '../scenarios/ALI-05.json';
import SEY_01 from '../scenarios/SEY-01.json';
import SEY_02 from '../scenarios/SEY-02.json';
import SEY_03 from '../scenarios/SEY-03.json';
import SEY_04 from '../scenarios/SEY-04.json';
import SEY_05 from '../scenarios/SEY-05.json';
import RAN_01 from '../scenarios/RAN-01.json';
import RAN_02 from '../scenarios/RAN-02.json';
import RAN_03 from '../scenarios/RAN-03.json';
import RAN_04 from '../scenarios/RAN-04.json';
import RAN_05 from '../scenarios/RAN-05.json';

// JSON types are too loose for TypeScript; validateScenario() checks the files at runtime instead.
export const scenarioSet: ReadonlyArray<Scenario> = [
  KAR_01, KAR_02, KAR_03, KAR_04, KAR_05,
  TAS_01, TAS_02, TAS_03, TAS_04, TAS_05,
  YAZ_01, YAZ_02, YAZ_03, YAZ_04, YAZ_05,
  ALI_01, ALI_02, ALI_03, ALI_04, ALI_05,
  SEY_01, SEY_02, SEY_03, SEY_04, SEY_05,
  RAN_01, RAN_02, RAN_03, RAN_04, RAN_05,
] as unknown as Scenario[];
