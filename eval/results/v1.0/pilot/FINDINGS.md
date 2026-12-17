# Pilot attempt 2 (17 Dec 2026, prompt bm074-act-2)

8 slots, Haiku 5.5 through the Beemy server.

- First pass: 3 success, 1 failed, 4 invalid. The invalid runs and the failed one had the same cause:
  Haiku 5.5 thinks before it answers, and the thinking used up the token limit (report 300, parse 400),
  so the answer came back empty or cut off. Slot 2 (SEY-S1 EN B) did every step right (PC 2010 paid
  ₺2.460 after TK 2412 went over the limit, ID and phone to the airline, calendar) but its message was
  cut off at "I booked", so the mentions check failed.
- Fix: limits parse 2000, plan 1500, act 3000, report 2000; a message cut off at the limit makes the run
  invalid instead of failed (the gateway now records the stop reason).
- After the fix the four invalid slots ran again: 4 success → 7 of 8. Slot 2 runs again with `--redo 2`.
