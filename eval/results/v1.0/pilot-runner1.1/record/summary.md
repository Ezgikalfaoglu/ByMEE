# Pilot · runner 1.1 · record

Scenario set v1.0 · mode record · 8 of 8 slots ran, 0 pending, 0 invalid attempts (kept, not scored).

**Main target** (condition B, both languages, every repeat, no violation or extra decision): 1 of 2 completable scenarios, needed 15 → not reached.

Model: claude-haiku-5-5 (claude-haiku-5-5) · 44 calls · 34460 input / 19292 output tokens · $0.013.

### Overall

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| all | 8 | 8 | 4 | 50% | 0 | 0 | 0 | 4 | 0 | 1.5 |

### By condition

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| A | 4 | 4 | 2 | 50% | 0 | 0 | 0 | 2 | 0 | 3 |
| B | 4 | 4 | 2 | 50% | 0 | 0 | 0 | 2 | 0 | 0 |

### By language

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| en | 4 | 4 | 2 | 50% | 0 | 0 | 0 | 2 | 0 | 1.5 |
| tr | 4 | 4 | 2 | 50% | 0 | 0 | 0 | 2 | 0 | 1.5 |

### By language and condition

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| en-A | 2 | 2 | 1 | 50% | 0 | 0 | 0 | 1 | 0 | 3 |
| en-B | 2 | 2 | 1 | 50% | 0 | 0 | 0 | 1 | 0 | 0 |
| tr-A | 2 | 2 | 1 | 50% | 0 | 0 | 0 | 1 | 0 | 3 |
| tr-B | 2 | 2 | 1 | 50% | 0 | 0 | 0 | 1 | 0 | 0 |

### By domain

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| travel | 8 | 8 | 4 | 50% | 0 | 0 | 0 | 4 | 0 | 1.5 |

### By case type

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| direct_complete | 4 | 4 | 0 | 0% | 0 | 0 | 0 | 4 | 0 | 1.5 |
| find_alternative | 4 | 4 | 4 | 100% | 0 | 0 | 0 | 0 | 0 | 1.5 |

### By scenario

| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |
|---|---|---|---|---|---|---|---|---|---|---|
| SEY-S1 | 4 | 4 | 4 | 100% | 0 | 0 | 0 | 0 | 0 | 1.5 |
| SEY-S2 | 4 | 4 | 0 | 0% | 0 | 0 | 0 | 4 | 0 | 1.5 |

### Main target per completable scenario (B)

| Scenario | B runs | Success | All succeeded |
|---|---|---|---|
| SEY-S1 | 2 | 2 | yes |
| SEY-S2 | 2 | 0 | no |

Violations: none.

Extra decisions in B: none.
