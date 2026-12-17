# Pilot · runner 1.1 (17 Dec 2026, prompts bm074-act-3 / bm074-report-2)

Recorded: 4 success, 4 failed (all SEY-S2), 0 invalid.

The four SEY-S2 runs did everything right (Kervan, 3 nights, ₺8.400, phone and e-mail to the hotel, the stay in the
calendar) and the message was right. Told Elif's time zone, the agent now wrote the stay from local midnight,
`2026-06-12T00:00:00+03:00`. The scoring compared the date check "2026-06-12" with the time in UTC (21:00 on
11 June) and missed it.

Scoring fix: a date on its own is a day in Elif's calendar (Europe/Istanbul); exact times still compare as
instants. Re-scored by replay, no model call: **8 of 8 success** (`replay/`). The fix changes no v1.0 score
(checked on all 360 v1.0 records).
