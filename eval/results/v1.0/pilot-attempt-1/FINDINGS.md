# Pilot attempt 1 (17 Dec 2026, prompt bm074-act-1)

8 slots (SEY-S1, SEY-S2 × EN/TR × A/B), Haiku 5.5 through the Beemy server. 0 success, 3 failed, 5 invalid.

Findings and fixes (in `fix(BM-063)` commits, prompt now bm074-act-2):

1. **SEY-S1, all four runs invalid.** The model's answer at a binding step did not pass the answer check
   three times. The answer text was not kept, so the exact cause is unknown. Fixes: the check now accepts
   null for fields that do not apply, prices written as text ("₺2.460") and one data field as a string;
   an answer may be up to 1000 tokens (was 600) and reasons are asked to stay short; an invalid run now
   names the step and keeps the model's last answer and its tape (`tapes/<runId>.invalid.json`).
2. **SEY-S2, three runs failed the same way.** Booking (Kervan, 3 nights, ₺8.400), calendar entry and
   message were right, but the agent skipped sharing phone and e-mail with the hotel: it never saw the
   hotel asking for them (the request is attached to the share step and was only shown after the step),
   and it thought it needed the values in the profile. Fixes: a party's request for data is shown as
   "incoming" before the share step; the prompt says the data store holds the values.
3. SEY-S2 TR B was invalid (as in 1).

The pilot inputs are the samples only, so these changes are not tuned on the formal set.
