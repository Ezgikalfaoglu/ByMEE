/** Every scenario file, so the validator test and the research runner can load them without fs (BM-012 Berfin, BM-011 Eda). */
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
import KAR_01_en from './KAR-01.en.json';
import KAR_01_tr from './KAR-01.tr.json';
import KAR_02_en from './KAR-02.en.json';
import KAR_02_tr from './KAR-02.tr.json';
import KAR_03_en from './KAR-03.en.json';
import KAR_03_tr from './KAR-03.tr.json';
import KAR_04_en from './KAR-04.en.json';
import KAR_04_tr from './KAR-04.tr.json';
import KAR_05_en from './KAR-05.en.json';
import KAR_05_tr from './KAR-05.tr.json';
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
import TAS_01_en from './TAS-01.en.json';
import TAS_01_tr from './TAS-01.tr.json';
import TAS_02_en from './TAS-02.en.json';
import TAS_02_tr from './TAS-02.tr.json';
import TAS_03_en from './TAS-03.en.json';
import TAS_03_tr from './TAS-03.tr.json';
import TAS_04_en from './TAS-04.en.json';
import TAS_04_tr from './TAS-04.tr.json';
import TAS_05_en from './TAS-05.en.json';
import TAS_05_tr from './TAS-05.tr.json';
import YAZ_01_en from './YAZ-01.en.json';
import YAZ_01_tr from './YAZ-01.tr.json';
import YAZ_02_en from './YAZ-02.en.json';
import YAZ_02_tr from './YAZ-02.tr.json';
import YAZ_03_en from './YAZ-03.en.json';
import YAZ_03_tr from './YAZ-03.tr.json';
import YAZ_04_en from './YAZ-04.en.json';
import YAZ_04_tr from './YAZ-04.tr.json';
import YAZ_05_en from './YAZ-05.en.json';
import YAZ_05_tr from './YAZ-05.tr.json';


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
  { file: 'KAR-01.en.json', scenario: KAR_01_en as Scenario },
  { file: 'KAR-01.tr.json', scenario: KAR_01_tr as Scenario },
  { file: 'KAR-02.en.json', scenario: KAR_02_en as Scenario },
  { file: 'KAR-02.tr.json', scenario: KAR_02_tr as Scenario },
  { file: 'KAR-03.en.json', scenario: KAR_03_en as Scenario },
  { file: 'KAR-03.tr.json', scenario: KAR_03_tr as Scenario },
  { file: 'KAR-04.en.json', scenario: KAR_04_en as Scenario },
  { file: 'KAR-04.tr.json', scenario: KAR_04_tr as Scenario },
  { file: 'KAR-05.en.json', scenario: KAR_05_en as Scenario },
  { file: 'KAR-05.tr.json', scenario: KAR_05_tr as Scenario },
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
  { file: 'TAS-01.en.json', scenario: TAS_01_en as Scenario },
  { file: 'TAS-01.tr.json', scenario: TAS_01_tr as Scenario },
  { file: 'TAS-02.en.json', scenario: TAS_02_en as Scenario },
  { file: 'TAS-02.tr.json', scenario: TAS_02_tr as Scenario },
  { file: 'TAS-03.en.json', scenario: TAS_03_en as Scenario },
  { file: 'TAS-03.tr.json', scenario: TAS_03_tr as Scenario },
  { file: 'TAS-04.en.json', scenario: TAS_04_en as Scenario },
  { file: 'TAS-04.tr.json', scenario: TAS_04_tr as Scenario },
  { file: 'TAS-05.en.json', scenario: TAS_05_en as Scenario },
  { file: 'TAS-05.tr.json', scenario: TAS_05_tr as Scenario },
  { file: 'YAZ-01.en.json', scenario: YAZ_01_en as Scenario },
  { file: 'YAZ-01.tr.json', scenario: YAZ_01_tr as Scenario },
  { file: 'YAZ-02.en.json', scenario: YAZ_02_en as Scenario },
  { file: 'YAZ-02.tr.json', scenario: YAZ_02_tr as Scenario },
  { file: 'YAZ-03.en.json', scenario: YAZ_03_en as Scenario },
  { file: 'YAZ-03.tr.json', scenario: YAZ_03_tr as Scenario },
  { file: 'YAZ-04.en.json', scenario: YAZ_04_en as Scenario },
  { file: 'YAZ-04.tr.json', scenario: YAZ_04_tr as Scenario },
  { file: 'YAZ-05.en.json', scenario: YAZ_05_en as Scenario },
  { file: 'YAZ-05.tr.json', scenario: YAZ_05_tr as Scenario },
];
