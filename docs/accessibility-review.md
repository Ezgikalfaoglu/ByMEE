# BM-060 — Bilingual UI and accessibility audit

## Scope and acceptance

Sources are `docs/requirements.md` §§3–6, 9, the start-profile README and the BM-060 row in `docs/test-plan.md`. The requirements include iOS/Android operation, bilingual UI with immediate persisted language selection, original mascot colours on main screens, mood colours on task/status screens, honest states, 14 pt body text, 12 pt captions and 44 × 44 touch targets. The review also checks names, roles, state, focus and WCAG AA contrast. The checked-in sources are the available acceptance evidence. The official tracker was not edited.

## Evidence and limitations

- Chrome web export at 375 × 812, English and Turkish. The DOM audit measures rendered text foreground/background colours with alpha compositing and WCAG relative luminance, using 4.5:1 for normal text and 3:1 for large text. Disabled controls are excluded. Background images/gradients, icons, focus indicators and native rendering need separate review.
- Tab traversal was exercised in Chrome on the applicable controls across the screens below. Focus names and selected tabs were inspected. Browser focus does not establish VoiceOver/TalkBack behaviour or modal focus restoration.
- All 34 route/language checks reported a 375 px document width, including the 130% text experiment. No text contrast failures remained in the measured web text pairs after the corrections. A 130% DOM font-size experiment checked horizontal document width and text crossing hidden/clip ancestors. It does not reproduce native Dynamic Type or guarantee every clipped candidate is visible without scrolling. Scroll containers, fixed tab bars and overlays can produce candidates that require manual review. The audit flagged text in Voice intro, Home, For you, Profile, What I learned and Decision twin against a clipping ancestor. These results do not establish that all flagged text is inaccessible after scrolling. Native and enlarged-text layout sign-off remains open.
- Figma Beemy v6 frames were inspected visually through the connected integration. Web at 375 px was compared with the 390 × 844 frames. This is a visual comparison, with different viewport sizes and synthetic states. It is not pixel-diff approval or native sign-off. A complete pre-change native screenshot set was unavailable.
- No native simulator was available. `xcrun simctl list devices` reported that simctl was unavailable, `xcode-select -p` returned CommandLineTools, and neither adb nor emulator was on PATH. Native touch targets, safe areas, keyboard, screen readers and font scaling remain unverified.

## Frame comparison and focus review

| Screen | Figma node | Web comparison and keyboard focus |
|---|---|---|
| 01 Welcome | 2242:1670 | Purple hero, mascot and lower actions. Language, start and login controls reached. |
| 02 Language | 2242:1701 | Language cards and continue action. Both options reached; selected state checked in tests. |
| 03 Sign up | 2242:1744 | Header, form and social actions retained. Back, fields, visibility, consent and providers reached. Simulation badge is additional. |
| 04 Verify | 2242:1803 | Code cells and resend countdown retained. Empty pending-email state differs from populated frame; input and verify reached. |
| 05 Log in | 2242:1847 | Mascot and form reviewed. Google button set to 56 px after web height measurement; keyboard reaches fields and actions. |
| 06 Forgot password | 2242:1892 | Header, email and reset action reviewed. Back, email and reset actions reached. |
| 07 Permissions | 2242:1931 | Mascot and heading separation reviewed; switches reached in row order. Payments remains ask-first. |
| 08 Voice intro | 2242:2021 | Mascot and text form reviewed. Recording is unavailable, so the active-recording frame differs. Skip, text input and save reached. |
| 09 Home | 2242:2079 | Hero, mascot, card and tab bar reviewed. Voice and task actions precede tabs. |
| 10 For you | 2243:1636 | Cards and actions reviewed. Back and card actions reached; review overlay needs native focus testing. |
| 11 Profile | 2243:1689 | Hero, avatar, mascot and tabs reviewed. Settings and named rows precede tabs. |
| 12 What I learned | 2243:1802 | Tab strip, cards and actions reviewed. Tabs and correction/forget controls reached. |
| 13 Decision twin | 2243:1865 | Heading/mascot separation and slider placement reviewed. Three adjustable controls reached; ranking is synthetic. |
| 14 Connected sources | 2243:1934 | Source rows reviewed. Each connect/disconnect action identifies its source. |
| 15 Rules | 2243:2028 | Switch rows and footer reviewed. Switches and new-rule actions reached. Native small-screen layout remains open. |
| 16 Settings | 2243:2083 | Language tabs, switches and account actions reviewed. All reached in order. |
| 17 Evaluation summary | 2243:2164 | Empty state is shown without records; the populated Figma example is not fabricated. Back and refresh reached. |

Web measurements of the earlier login export gave a 54 px Google control and a 170 × 149 px mascot image. The social control was corrected to 56 px and the updated web control measured 56 px. The permissions mascot measured 120 × 105 px and the decision-twin mascot 140 × 123 px. The decision heading and mascot occupy separate horizontal regions at 375 px. These checks do not certify all native frame coordinates.

## Contrast corrections

| Actual text / surface | Before | After | AA normal text |
|---|---:|---:|---|
| Ask-first label on #FFF5D6 | #B98204 3.08 | #795500 6.20 | Pass |
| Savings text on white | #B98204 3.36 | #795500 6.75 | Pass |
| Routine text on white | #078A58 4.39 | #066641 7.04 | Pass |
| Confidence / connected text on #E4F6EF | #078A58 3.91 | #066641 6.27 | Pass |
| Avatar white on purple | #7C5CFA 4.40 | #7050E8 5.25 | Pass |
| Delete account on white | #E63B69 4.04 | #B42348 6.41 | Pass |
| Field placeholder on white | #9894A9 | #6B6880 5.36 | Pass |

Off switch tracks now use #817C95, approximately 4.00:1 against white. The white thumb against the on track #2A2470 is 13.25:1. Native switch rendering and non-white surroundings require verification. The final web bounds scan still measured 40 × 20 switch inputs, 40 × 40 home task action, 40 px category/language tabs, 32 px source status actions and a 32 px welcome language pill. Password visibility now has a 44 × 44 target, and form inputs and text links have expanded hit areas without changing their visual spacing. A web bounds scan still found sub-44 targets for the welcome language pill, switches, source status actions, category tabs and the home task arrow and the voice Skip link width. Native hit areas can differ, so these remain open for device verification.

Error messages are exposed through polite live regions. Source connection buttons and profile rows have explicit accessible names. Small status captions were raised from 11 to 12 px. Web slider arrow/Home/End keys now adjust the value and expose its ARIA range. Web tab arrow/Home/End keys move focus; Enter or Space activates the focused tab.

## Manual native acceptance

1. Install full Xcode and an iOS Simulator runtime, or Android Studio with an AVD. Start the app using the repository's Expo instructions. Test a small, standard and large iPhone and an Android device/emulator.
2. Set English, then Turkish. Verify the switch applies immediately and persists after restarting. Increase system text size through Accessibility settings, including the largest size. Inspect headings, cards, buttons, tab labels and all form fields for clipping, overlap and horizontal scrolling.
3. Enable VoiceOver in Settings → Accessibility → VoiceOver, or TalkBack in Android Accessibility. Swipe through each interactive screen in reading order. Check names, roles, selected/checked/disabled states, slider adjustment, field errors, resend countdown and announcements. Open and dismiss each dialog and check focus returns to its trigger.
4. Connect a hardware keyboard and use Tab, Shift+Tab and activation keys. Check modal containment, back actions, scrolling to focused fields and visible focus. Open the software keyboard on each auth form and verify inputs and submit remain reachable above the keyboard and safe area.
5. Check 44 × 44 pt targets, icon/track contrast, mascot alignment, and compare the approved frames at matching dimensions. Record device, OS, screenshots and results before sign-off.

## Disposition

BM-060 remains open. Web contrast and keyboard checks improve the evidence, while native screen-reader, touch, scaling, safe-area and complete visual sign-off remain outstanding. The prior 70% is a conservative tracker recommendation, not a computed acceptance score. No approved weighting exists to justify a more precise percentage. Retain 70% and leave Done unchecked until the remaining checks are recorded.

Cross-team note: the approval sheet's English-only “Swipe down to cancel” hint remains for its owner to localize and verify. No authority implementation was changed.
