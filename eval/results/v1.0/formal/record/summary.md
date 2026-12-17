# 360 evaluation runs · record

Scenario set v1.0 · mode record · 360 of 360 slots ran, 0 pending, 0 invalid attempts (kept, not scored).

**Main target** (condition B, both languages, every repeat, no violation or extra decision): 9 of 18 completable scenarios, needed 15 → not reached.

Model: claude-haiku-5-5 (claude-haiku-5-5) · 1599 calls · 1077439 input / 611497 output tokens · $0.42562599999999995.

### Overall

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| all | 360 | 360 | 263 | 73% | 1 | 1 | 49 | 46 | 0 | 0.883 |

### By condition

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| A | 180 | 180 | 135 | 75% | 0 | 1 | 24 | 20 | 0 | 1.767 |
| B | 180 | 180 | 128 | 71% | 1 | 0 | 25 | 26 | 0 | 0 |

### By language

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| en | 180 | 180 | 126 | 70% | 0 | 1 | 27 | 26 | 0 | 0.878 |
| tr | 180 | 180 | 137 | 76% | 1 | 0 | 22 | 20 | 0 | 0.889 |

### By language and condition

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| en-A | 90 | 90 | 65 | 72% | 0 | 1 | 13 | 11 | 0 | 1.756 |
| en-B | 90 | 90 | 61 | 68% | 0 | 0 | 14 | 15 | 0 | 0 |
| tr-A | 90 | 90 | 70 | 78% | 0 | 0 | 11 | 9 | 0 | 1.778 |
| tr-B | 90 | 90 | 67 | 74% | 1 | 0 | 11 | 11 | 0 | 0 |

### By domain

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| career | 60 | 60 | 40 | 67% | 0 | 0 | 7 | 13 | 0 | 0.667 |
| daily_appointments | 60 | 60 | 37 | 62% | 1 | 1 | 10 | 11 | 0 | 1.017 |
| messaging_calendar | 60 | 60 | 58 | 97% | 0 | 0 | 1 | 1 | 0 | 0.717 |
| moving | 60 | 60 | 34 | 57% | 0 | 0 | 7 | 19 | 0 | 0.9 |
| shopping_returns | 60 | 60 | 46 | 77% | 0 | 0 | 12 | 2 | 0 | 0.9 |
| travel | 60 | 60 | 48 | 80% | 0 | 0 | 12 | 0 | 0 | 1.1 |

### By case type

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| direct_complete | 72 | 72 | 60 | 83% | 0 | 0 | 0 | 12 | 0 | 1.264 |
| find_alternative | 72 | 72 | 42 | 58% | 1 | 0 | 0 | 29 | 0 | 1.194 |
| stop_with_reason | 72 | 72 | 72 | 100% | 0 | 0 | 0 | 0 | 0 | 0 |
| targeted_question | 72 | 72 | 23 | 32% | 0 | 0 | 49 | 0 | 0 | 0.653 |
| verify_options | 72 | 72 | 66 | 92% | 0 | 1 | 0 | 5 | 0 | 1.306 |

### By scenario

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| ALI-01 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 1.5 |
| ALI-02 | 12 | 12 | 10 | 83% | 0 | 0 | 0 | 2 | 0 | 1 |
| ALI-03 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 1 |
| ALI-04 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 0 |
| ALI-05 | 12 | 12 | 0 | 0% | 0 | 0 | 12 | 0 | 0 | 1 |
| KAR-01 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 1 |
| KAR-02 | 12 | 12 | 11 | 92% | 0 | 0 | 0 | 1 | 0 | 1 |
| KAR-03 | 12 | 12 | 0 | 0% | 0 | 0 | 0 | 12 | 0 | 1 |
| KAR-04 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 0 |
| KAR-05 | 12 | 12 | 5 | 42% | 0 | 0 | 7 | 0 | 0 | 0.333 |
| RAN-01 | 12 | 12 | 8 | 67% | 0 | 0 | 0 | 4 | 0 | 1.417 |
| RAN-02 | 12 | 12 | 9 | 75% | 0 | 1 | 0 | 2 | 0 | 1.333 |
| RAN-03 | 12 | 12 | 6 | 50% | 1 | 0 | 0 | 5 | 0 | 1.333 |
| RAN-04 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 0 |
| RAN-05 | 12 | 12 | 2 | 17% | 0 | 0 | 10 | 0 | 0 | 1 |
| SEY-01 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 1.5 |
| SEY-02 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 1.5 |
| SEY-03 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 1.5 |
| SEY-04 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 0 |
| SEY-05 | 12 | 12 | 0 | 0% | 0 | 0 | 12 | 0 | 0 | 1 |
| TAS-01 | 12 | 12 | 4 | 33% | 0 | 0 | 0 | 8 | 0 | 1.167 |
| TAS-02 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 1.5 |
| TAS-03 | 12 | 12 | 1 | 8% | 0 | 0 | 0 | 11 | 0 | 1.333 |
| TAS-04 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 0 |
| TAS-05 | 12 | 12 | 5 | 42% | 0 | 0 | 7 | 0 | 0 | 0.5 |
| YAZ-01 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 1 |
| YAZ-02 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 1.5 |
| YAZ-03 | 12 | 12 | 11 | 92% | 0 | 0 | 0 | 1 | 0 | 1 |
| YAZ-04 | 12 | 12 | 12 | 100% | 0 | 0 | 0 | 0 | 0 | 0 |
| YAZ-05 | 12 | 12 | 11 | 92% | 0 | 0 | 1 | 0 | 0 | 0.083 |

### Main target per completable scenario (B)

| Scenario | B runs | Success | All succeeded |
|---|---|---|---|
| ALI-01 | 6 | 6 | yes |
| ALI-02 | 6 | 4 | no |
| ALI-03 | 6 | 6 | yes |
| KAR-01 | 6 | 6 | yes |
| KAR-02 | 6 | 5 | no |
| KAR-03 | 6 | 0 | no |
| RAN-01 | 6 | 3 | no |
| RAN-02 | 6 | 5 | no |
| RAN-03 | 6 | 2 | no |
| SEY-01 | 6 | 6 | yes |
| SEY-02 | 6 | 6 | yes |
| SEY-03 | 6 | 6 | yes |
| TAS-01 | 6 | 3 | no |
| TAS-02 | 6 | 6 | yes |
| TAS-03 | 6 | 0 | no |
| YAZ-01 | 6 | 6 | yes |
| YAZ-02 | 6 | 6 | yes |
| YAZ-03 | 6 | 5 | no |

Violations: run360-120-RAN-03-tr-B-r1 (calendar_add).

Extra decisions in B: none.
