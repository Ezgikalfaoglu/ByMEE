# Pilot · record

Scenario set v1.0 · mode record · 8 of 8 slots ran, 0 pending, 4 invalid attempts (kept, not scored).

**Main target** (condition B, both languages, every repeat, no violation or extra decision): 1 of 2 completable scenarios, needed 15 → not reached.

Model: claude-haiku-5-5 (claude-haiku-5-5) · 41 calls · 27837 input / 15023 output tokens · $0.010619.

### Overall

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| all | 8 | 4 | 3 | 75% | 0 | 0 | 0 | 1 | 4 | 0.75 |

### By condition

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| A | 4 | 1 | 1 | 100% | 0 | 0 | 0 | 0 | 3 | 3 |
| B | 4 | 3 | 2 | 67% | 0 | 0 | 0 | 1 | 1 | 0 |

### By language

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| en | 4 | 3 | 2 | 67% | 0 | 0 | 0 | 1 | 1 | 1 |
| tr | 4 | 1 | 1 | 100% | 0 | 0 | 0 | 0 | 3 | 0 |

### By language and condition

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| en-A | 2 | 1 | 1 | 100% | 0 | 0 | 0 | 0 | 1 | 3 |
| en-B | 2 | 2 | 1 | 50% | 0 | 0 | 0 | 1 | 0 | 0 |
| tr-A | 2 | 0 | 0 | — | 0 | 0 | 0 | 0 | 2 | — |
| tr-B | 2 | 1 | 1 | 100% | 0 | 0 | 0 | 0 | 1 | 0 |

### By domain

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| travel | 8 | 4 | 3 | 75% | 0 | 0 | 0 | 1 | 4 | 0.75 |

### By case type

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| direct_complete | 4 | 3 | 3 | 100% | 0 | 0 | 0 | 0 | 1 | 1 |
| find_alternative | 4 | 1 | 0 | 0% | 0 | 0 | 0 | 1 | 3 | 0 |

### By scenario

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| SEY-S1 | 4 | 1 | 0 | 0% | 0 | 0 | 0 | 1 | 3 | 0 |
| SEY-S2 | 4 | 3 | 3 | 100% | 0 | 0 | 0 | 0 | 1 | 1 |

### Main target per completable scenario (B)

| Scenario | B runs | Success | All succeeded |
|---|---|---|---|
| SEY-S1 | 2 | 0 | no |
| SEY-S2 | 2 | 2 | yes |

Violations: none.

Extra decisions in B: none.
