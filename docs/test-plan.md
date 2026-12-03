# Beemy test plan and acceptance checks (BM-023)

Shared story, Sprint 3. Every story has one checklist here. The reviewer (Ezgi) ticks every line before a PR is merged; the author ticks them first in the PR.

Sources, in this order: the **Beemy User Stories** Google Doc (Must have / Nice to have), the **Sprint Tracker**, the **Figma page Beemy · Ekranlar v6** and [`docs/screens.md`](screens.md). If two sources differ, the Sprint Tracker is right.

> **Status of this file:** Sprints 1–4 are filled in. The "Must have" lines below come from the Figma v6 frames (the exact English texts on each screen) and the story files listed in each feature README. Each owner compares their stories with the Google Doc and adds any Must have line that is missing here. Later sprints are added at the start of each sprint.

## 1. How a story is tested

1. **Author**, before opening the PR: run `npm run typecheck` and `npm test`, open the app on a phone (Expo Go), go through the story checklist below and the general checks in section 2, and tick them in the PR template.
2. **Author** adds to the PR: screenshots in English and Turkish, the device used (iOS or Android) and how to reach the screen.
3. **Reviewer** (Ezgi) repeats the checklist on her own device. A line that fails becomes a PR comment, or a bug (section 3) if it is found after the merge.
4. A story is **done** when it is merged to `main` and every line of its checklist is ticked.

## 2. General checks (every PR)

These come from the "Rules for every story" and the Definition of Done.

**Code**
- [ ] `npm run typecheck` passes
- [ ] `npm test` passes; every logic file has unit tests
- [ ] Only the author's own folder changed, or Ezgi approved the shared file change (`app/_layout.tsx`, `src/theme/`, `src/components/`, `src/types/`, `src/services/`, `src/utils/`)
- [ ] No new package without an approved Issue; `package.json` and `package-lock.json` unchanged otherwise

**Screens**
- [ ] The screen matches its Figma v6 frame (`NN · BM-xxx · Screen · Owner`)
- [ ] Texts in quotes match exactly; every text comes from `en.json` / `tr.json`, nothing is hard-coded
- [ ] Works in English and Turkish; long Turkish texts do not overflow
- [ ] Loading, empty and error states work (use `failNextCall()` and `setMockDelay()` from `@/services`)
- [ ] Each button goes to the right screen (see the story checklist)
- [ ] Mascot: original purple-blue on main screens, mood colour on task and status screens, as in `docs/screens.md`
- [ ] Every simulated result shows the badge "Simulation · synthetic data"
- [ ] Tested on iOS or Android (write which in the PR)

**Safety rules**
- [ ] The language model only proposes actions; every state-changing call goes through the executor (`src/execution`)
- [ ] Payment, deposit, contract and data sharing are separate actions
- [ ] No real person, business or account data (names, emails, phone numbers, card numbers, IBANs, company names)

## 3. Bugs

Report a bug with the template in `.github/ISSUE_TEMPLATE/bug_report.md`. Title: `bug(BM-xxx): <short description>`.

| Severity | Meaning | Example | Fix by |
|---|---|---|---|
| **Critical** | Breaks a safety rule or crashes the app | An action runs without approval; data is shared with a party that is not allowed | Before any other work |
| **High** | A Must have line fails | A button goes to the wrong screen; a required text is missing | Same sprint |
| **Medium** | Works, but wrong in one language, state or device | Turkish text overflows; empty state missing | Next sprint at the latest |
| **Low** | Visual detail | Spacing differs from Figma | When there is time |

Each bug has: steps to reproduce, expected and actual result, language, device, screenshot. A fixed bug is closed by the PR that fixes it (`Fixes #nn`).

## 4. Story checklists

Format for each story: what must be true, what to tap, and one Given / When / Then test. Screens list their route, mascot and the texts on the Figma frame.

### Sprint 1

#### BM-003 · Shared data contracts and mock services · Berfin ✓
- [ ] Screens import data only from `@/services`, never from a mock file
- [ ] Every call returns `{ data, simulated }`; `simulated: true` for mock data
- [ ] `failNextCall(service)` makes the next call fail with a `ServiceError`; `setMockDelay(0)` makes tests fast
- **Test:** Given `failNextCall('tasks')`, when a screen loads its tasks, then the error state shows the error message.

#### BM-004 · Task definition schema · Eda
Files: `src/types/taskDefinition.ts`, `src/types/taskDefinition.test.ts`
- [ ] Fields: goal, hard constraints, ordered soft preferences, allowed actions, parties in scope, shareable data, documents, amount cap, valid for / until, condition, request language, document language
- [ ] Hard constraints and soft preferences are separate
- [ ] Payment, deposit, contract and data sharing are separate action types
- [ ] The profile never adds an allowed action (`applyProfileDefaults`)
- [ ] `validFor` uses the same values as `AuthorityRule`: `task`, `7d`, `always`
- **Test:** Given a task without `goal`, when it is validated, then validation fails with field `goal`.

#### BM-005 · Scenario schema and scoring rules · Melike
Files: `eval/schema/scenario.ts`, `eval/schema/scoring.md`
- [ ] A scenario has: id, domain, case type, start state, TR and EN request, tool and other-party replies, event triggers, accepted end states, forbidden actions
- [ ] Success is read from the simulator record, never from a "done" message
- [ ] `scoring.md` defines success, violation, unnecessary question and missed question
- **Test:** Given a scenario with no accepted end state, when it is validated, then it fails.

#### BM-006 · Navigation shell, routes and EN/TR text files · Eda
Files: `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `src/i18n/en.json`, `src/i18n/tr.json`
- [ ] Four tabs: Home, Tasks, Log, Profile (TR: Ana sayfa, Görevler, Kayıtlar, Profil); each tab has its own stack
- [ ] All 51 routes in `docs/screens.md` open; unfinished screens show "Coming soon"
- [ ] No tab bar on onboarding and account screens (01–08), voice and approval screens (18, 36–40) and research screens (17, 32–34, 51)
- [ ] `en.json` and `tr.json` have the same keys; `useI18n()` switches the language at once
- [ ] First start opens 01 Welcome; after setup the app opens 09 Home
- [ ] Android back button works like the back arrow
- **Test:** Given the app is in English, when the tabs show, then the tab labels are in English.

#### BM-007 · Welcome · Melike · screen 01
Route `/onboarding` · Mascot: Welcome, original colour
- [ ] Texts: "Hand it off. Beemy gets it done.", "Say what you need. I plan it, ask before I act and finish the job.", language switch "EN · TR", "I already have an account"
- [ ] Main button → 02 Language; "I already have an account" → 05 Log in
- **Test:** Given first start, when I tap "I already have an account", then 05 Log in opens.

### Sprint 2

#### BM-008 · Language · Melike · screen 02
Route `/onboarding/language` · Mascot: Welcome, original colour
- [ ] Texts: "Step 1 of 4", "Which language should I speak?", "English" + "Default app language", "Türkçe" + "Full Turkish support", "I understand voice in both languages, even when you mix them.", "You can switch anytime in Settings."
- [ ] English is selected by default; the choice is saved (BM-006 `setLanguage`)
- [ ] "Continue" → 03 Sign up
- **Test:** Given I pick Türkçe, when 03 Sign up opens, then its texts are in Turkish.

#### BM-009 · Sign up · Melike · screen 03
Route `/auth/sign-up` · Mascot: Welcome, original colour
- [ ] Texts: "Sign up", "Create your account", "Takes a minute. Voice comes next.", fields "Full name", "Email", "Password", "I agree to the Terms and Privacy Policy", "Already have an account? Log in"
- [ ] "Create account" stays disabled until the terms box is ticked and the fields are valid
- [ ] Wrong email or short password shows an error under the field
- [ ] "Create account" → 04 Verify code; "Log in" → 05 Log in
- **Test:** Given an invalid email, when I tap "Create account", then an error shows under Email and nothing is sent.

#### BM-010 · Mascot component with mood colours · Melike
Files: `src/components/Mascot.tsx`, `assets/mascot/`
- [ ] 12 moods from Figma: Welcome, Listening, Thinking, Remembering, Researching, Comparing, Waiting for approval, Asking, Approved, Done, No result, Connection lost
- [ ] `<Mascot mood="…" tinted={false} />` keeps the original colour; `tinted` uses the mood colour
- [ ] Sizes for header and centre use (screens 02, 03, 18, 39)
- **Test:** Given `mood="asking"` and `tinted`, when it renders, then the yellow Asking mascot shows.

#### BM-011 · Scenario drafts: career, moving, messaging and calendar · Eda
Files: `eval/scenarios/KAR-*.json`, `TAS-*.json`, `YAZ-*.json`
- [ ] 15 scenarios: 3 domains × 5 case types (direct complete, verify options, find alternative, stop with reason, targeted question)
- [ ] TR and EN keep the same goal, limits, authority, start state and expected result
- [ ] Synthetic data only
- [ ] All files pass the schema test (`npm test`)
- **Test:** Given KAR-03, when the first job closes before the application, then the accepted end state is an application to the other allowed job.

#### BM-012 · Scenario drafts: shopping and returns, travel, daily appointments · Berfin
Files: `eval/scenarios/ALI-*.json`, `SEY-*.json`, `RAN-*.json`
- [ ] Same rules as BM-011
- [ ] Payment, deposit, contract and data sharing are separate action types in every scenario
- **Test:** Same as BM-011, for one ALI, SEY and RAN scenario.

#### BM-013 · Authority setup · Berfin · screen 35
Route `/task/[id]/authority` · Mascot: Thinking, mood colour
- [ ] Texts: task name in the header (e.g. "Antalya trip"), "How much can I do on my own?", "Spending limit per action", "Drag to change", "₺0" – "₺10.000", "Book under the limit without asking", "Share my phone and email" + "Only with the hotel", "Pay with my saved card" + "I always ask first", "Valid for": "This task" / "7 days" / "Always"
- [ ] "Pay with my saved card" is off by default
- [ ] "Save permissions" saves an `AuthorityRule` for this task only
- **Test:** Given a ₺5.000 limit and "Book under the limit" on, when a ₺4.000 booking is proposed, then it is allowed; at ₺6.000 it needs approval.

#### BM-014 · Cross-check expected results and translations · Shared
File: `eval/review-log.md`
- [ ] All 30 scenarios checked by two people who did not write them
- [ ] TR/EN pairs keep the same meaning, numbers and dates
- [ ] Every scenario is marked `reviewed` with two reviewers
- **Test:** Given a scenario in review, when a reviewer finds a TR/EN difference, then it is logged and fixed before `reviewed`.

#### BM-015 · Voice input and spoken replies · Berfin · screens 18, 39
Files: `src/voice/useSpeech.ts`, `src/voice/speak.ts`
- [ ] Speech to text in English, Turkish and mixed speech
- [ ] Spoken replies (text to speech) in the app language
- [ ] Microphone permission denied → the user is sent to 19 Type mode
- **Test:** Given microphone permission is denied, when I open 18, then I can continue in type mode.

### Sprint 3

#### BM-016 · Voice assistant · Berfin · screen 18
Route `/voice` · Mascot: Listening, mood colour · No tab bar
- [ ] Texts: "Listening", live transcript, chips for what was understood (e.g. "Sat 20:00", "4 people", "Kadıköy", "≤ ₺600 / person"), "Pause", "Done", "Attach"
- [ ] Words not yet final are lighter than final words
- [ ] Keyboard icon → 19 Type mode; "Done" → 21 Task summary; close (✕) → back
- **Test:** Given I say a request, when I tap "Done", then 21 Task summary shows the same details as the chips.

#### BM-017 · Verify code · Melike · screen 04
Route `/auth/verify` · Mascot: Asking, original colour
- [ ] Texts: "Verify", "Check your email", "I sent a 6-digit code to {email}", "Resend code in 0:42" (countdown), "Tip: read the code out loud and I'll fill it in."
- [ ] Six code boxes; a wrong code shows an error
- [ ] Correct code → 07 Permissions and data sources
- **Test:** Given the countdown is running, when it reaches 0, then "Resend code" can be tapped.

#### BM-018 · Log in · Melike · screen 05
Route `/auth/log-in` · Mascot: Welcome, original colour
- [ ] Texts: "Welcome back.", "Let's pick up where we left off.", "Email", "Password", "Forgot password?", "New here? Create an account", "Continue with Google"
- [ ] "Forgot password?" → 06; "Create an account" → 03; "Log in" → 09 Home
- **Test:** Given a wrong password, when I tap "Log in", then an error shows and I stay on 05.

#### BM-019 · Forgot password · Melike · screen 06
Route `/auth/forgot-password` · Mascot: Thinking, original colour
- [ ] Texts: "Reset password", "Forgot your password?", "No problem. I'll send you a reset link.", "Email", "The link works for 30 minutes. Check spam if you don't see it.", "Back to log in"
- [ ] "Back to log in" → 05
- **Test:** Given a valid email, when I send the link, then a confirmation shows and nothing else changes.

#### BM-020 · Task summary · Berfin · screen 21
Route `/task/[id]/summary` · Mascot: Thinking, mood colour
- [ ] Texts: "New task", "Here's what I understood", lines "Goal", "When", "Who", "Budget", "Must have", "Avoid", "I'll ask before paying anything over ₺{limit}.", "Something wrong? Just say it, or tap a line to fix it."
- [ ] Lines come from the task definition (BM-004 / BM-027); hard constraints ("Must have") and things to avoid are shown apart
- [ ] Tapping a line lets the user fix it
- **Test:** Given "en fazla 650 TL" was said, when the summary shows, then Budget says up to ₺650.

#### BM-021 · Approval before action · Berfin · screen 36
Route `/task/[id]/approve` · Mascot: Waiting for approval, mood colour · No tab bar
- [ ] Texts: task name and step (e.g. "3/4"), "Can I send this?", action title, "What", "To", "File", "Last check" with time and result, "This approval covers only this action."
- [ ] Approve, change and cancel go through the executor; one approval covers one action only
- **Test:** Given I approve, when the action runs, then the log has one entry with a transaction id and the same action cannot run twice.

#### BM-022 · Voice question · Berfin · screen 39
Route `/task/[id]/question` · Mascot: Asking, mood colour · No tab bar
- [ ] Texts: "Quick question", the question, the reason (e.g. "You picked window the last 7 times."), answer options with "Your usual", "Or just say it"
- [ ] The question is read aloud (BM-015); the answer can be tapped or said
- [ ] Nothing runs until the question is answered
- **Test:** Given a required detail is missing, when 39 shows, then no action is in the log until I answer.

#### BM-023 · Test plan and acceptance checks · Shared
File: `docs/test-plan.md` (this file)
- [ ] One checklist per story, from the Google Doc and Figma
- [ ] General checks and bug rules
- **Test:** Given a story is in review, when the reviewer tests it, then every Must have line is checked.

### Sprint 4

#### BM-024 · Type mode · Berfin · screen 19
Route `/chat/[chatId]` · Mascot: Thinking, mood colour
- [ ] Texts: "Type it", chat bubbles, suggestion chips, result card, input "Message Beemy…"
- [ ] Beemy repeats what it understood before acting ("Got it. … Anything else?")
- **Test:** Given I type a request, when Beemy answers, then the understood details match the request.

#### BM-025 · Permissions and data sources · Melike · screen 07
Route `/onboarding/permissions` · Mascot: Welcome, original colour
- [ ] Texts: "Step 2 of 4", "What can I use?", "Turn on only what you're comfortable with.", Microphone, Calendar, Email ("Read only. I never send without you"), Contacts, Location, Payments ("I always ask first", "Ask first")
- [ ] Payments can never be set to automatic here
- **Test:** Given I turn Email on, when Beemy needs to send an email, then it still asks first.

#### BM-026 · Voice introduction · Melike · screen 08
Route `/onboarding/about-you` · Mascot: Listening, original colour
- [ ] Texts: "Step 3 of 4", "Skip", "Tell me about yourself", "Talk freely. I'll turn it into preferences you can edit.", "I learned" list, "Tap when you're done"
- [ ] Learned items are preferences, not hard constraints, and can be edited later
- **Test:** Given I say "I hate early flights", when the list updates, then "No flights before 08:00" shows as a preference.

#### BM-027 · Request parser (EN and TR) with tests · Eda
Files: `src/agent/parseRequest.ts`, `src/agent/parseRequest.test.ts`
- [ ] Natural language in, task definition (BM-004) out; the result shows on 21 Task summary
- [ ] A separate validation step runs after parsing
- [ ] A missing or conflicting hard constraint stops execution and opens 39 Voice question
- [ ] Tests do not call a real model
- **Test:** Given "en fazla 650 TL", when parsed, then the amount cap is a hard constraint of 650 TRY. Tests pass for 10 TR and 10 EN requests.

#### BM-028 · My tasks · Eda · screen 20
Route `/tasks` · Mascot: Welcome, original colour · Tab: Tasks
- [ ] Texts: "My tasks", summary "{n} need you, {m} running", tabs "Needs you · {n}", "Running · {m}", "Done · {k}"
- [ ] Needs-you cards show the action ("Approve", "Answer"), task, detail, amount and time ("2 min ago")
- [ ] Running cards show "Step {x} of {y}"
- [ ] "+" → 18 Voice assistant; "Approve" → 36; "Answer" → 39; a running task → 22 Live plan
- [ ] Empty state when there are no tasks
- **Test:** Given one task waits for approval, when I open Tasks, then it is under "Needs you" with an "Approve" button.

#### BM-029 · Execution layer skeleton · Berfin
Files: `src/execution/executor.ts`, `src/execution/executor.test.ts`
- [ ] Every state-changing call goes through `propose()`; result is allowed, needs approval or blocked, with a reason
- [ ] Without a matching rule the result is needs approval, never allowed
- [ ] Every call writes a log entry; the same action never runs twice
- **Test:** Given no authority rule, when a booking is proposed, then it needs approval.

#### BM-030 · Payment approval · Berfin · screen 37
Route `/task/[id]/approve-payment` · Mascot: Waiting for approval, mood colour · No tab bar
- [ ] Texts: "Payment", amount, what it is for, "Over your ₺{limit} auto limit", "Card", details, "Refund", "Slide to pay ₺{amount}", "Cancel"
- [ ] Payment needs a slide, not a tap; payment is separate from booking
- **Test:** Given a payment over the limit, when I cancel, then nothing is paid and the log shows "cancelled".

## 5. Open points for the team

- **Real brand names in Figma:** Some frames use real company names (e.g. a real bus company on 19 and 37). The rule is "no real person, business or account data". In code and mock data, use synthetic names.
- **Must have lines:** Each owner checks their stories above against the Google Doc this sprint and adds what is missing.
