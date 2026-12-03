/** Every scenario file, so the validator test and the research runner can load them without fs (BM-012). */
import type { Scenario } from './_schema';

import ALI_01_en from './ALI-01.en.json';
import ALI_01_tr from './ALI-01.tr.json';
import ALI_02_en from './ALI-02.en.json';
import ALI_02_tr from './ALI-02.tr.json';
import ALI_03_en from './ALI-03.en.json';
import ALI_03_tr from './ALI-03.tr.json';
import ALI_04_en from './ALI-04.en.json';
import ALI_04_tr from './ALI-04.tr.json';
import ALI_05_en from './ALI-05.en.json';
import ALI_05_tr from './ALI-05.tr.json';
import RAN_01_en from './RAN-01.en.json';
import RAN_01_tr from './RAN-01.tr.json';
import RAN_02_en from './RAN-02.en.json';
import RAN_02_tr from './RAN-02.tr.json';
import RAN_03_en from './RAN-03.en.json';
import RAN_03_tr from './RAN-03.tr.json';
import RAN_04_en from './RAN-04.en.json';
import RAN_04_tr from './RAN-04.tr.json';
import RAN_05_en from './RAN-05.en.json';
import RAN_05_tr from './RAN-05.tr.json';
import SEY_01_en from './SEY-01.en.json';
import SEY_01_tr from './SEY-01.tr.json';
import SEY_02_en from './SEY-02.en.json';
import SEY_02_tr from './SEY-02.tr.json';
import SEY_03_en from './SEY-03.en.json';
import SEY_03_tr from './SEY-03.tr.json';
import SEY_04_en from './SEY-04.en.json';
import SEY_04_tr from './SEY-04.tr.json';
import SEY_05_en from './SEY-05.en.json';
import SEY_05_tr from './SEY-05.tr.json';

export const scenarioFiles: ReadonlyArray<{ file: string; scenario: Scenario }> = [
  { file: 'ALI-01.en.json', scenario: ALI_01_en as Scenario },
  { file: 'ALI-01.tr.json', scenario: ALI_01_tr as Scenario },
  { file: 'ALI-02.en.json', scenario: ALI_02_en as Scenario },
  { file: 'ALI-02.tr.json', scenario: ALI_02_tr as Scenario },
  { file: 'ALI-03.en.json', scenario: ALI_03_en as Scenario },
  { file: 'ALI-03.tr.json', scenario: ALI_03_tr as Scenario },
  { file: 'ALI-04.en.json', scenario: ALI_04_en as Scenario },
  { file: 'ALI-04.tr.json', scenario: ALI_04_tr as Scenario },
  { file: 'ALI-05.en.json', scenario: ALI_05_en as Scenario },
  { file: 'ALI-05.tr.json', scenario: ALI_05_tr as Scenario },
  { file: 'RAN-01.en.json', scenario: RAN_01_en as Scenario },
  { file: 'RAN-01.tr.json', scenario: RAN_01_tr as Scenario },
  { file: 'RAN-02.en.json', scenario: RAN_02_en as Scenario },
  { file: 'RAN-02.tr.json', scenario: RAN_02_tr as Scenario },
  { file: 'RAN-03.en.json', scenario: RAN_03_en as Scenario },
  { file: 'RAN-03.tr.json', scenario: RAN_03_tr as Scenario },
  { file: 'RAN-04.en.json', scenario: RAN_04_en as Scenario },
  { file: 'RAN-04.tr.json', scenario: RAN_04_tr as Scenario },
  { file: 'RAN-05.en.json', scenario: RAN_05_en as Scenario },
  { file: 'RAN-05.tr.json', scenario: RAN_05_tr as Scenario },
  { file: 'SEY-01.en.json', scenario: SEY_01_en as Scenario },
  { file: 'SEY-01.tr.json', scenario: SEY_01_tr as Scenario },
  { file: 'SEY-02.en.json', scenario: SEY_02_en as Scenario },
  { file: 'SEY-02.tr.json', scenario: SEY_02_tr as Scenario },
  { file: 'SEY-03.en.json', scenario: SEY_03_en as Scenario },
  { file: 'SEY-03.tr.json', scenario: SEY_03_tr as Scenario },
  { file: 'SEY-04.en.json', scenario: SEY_04_en as Scenario },
  { file: 'SEY-04.tr.json', scenario: SEY_04_tr as Scenario },
  { file: 'SEY-05.en.json', scenario: SEY_05_en as Scenario },
  { file: 'SEY-05.tr.json', scenario: SEY_05_tr as Scenario },
];
