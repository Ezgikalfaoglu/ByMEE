# BM-060 — Bilingual UI and accessibility review

**Scope:** Melike-owned screens in `src/features/start-profile/screens/` and their Expo Router routes. This is a source-code review record; it is not a substitute for VoiceOver, TalkBack, device-size, or screenshot verification.

## Review status

- Reviewed the Melike-owned screen inventory and route wiring documented in `src/features/start-profile/README.md`.
- New Sprint 6–7 controls use accessible button, switch, slider, tab, and heading roles where supported by React Native. Interactive icon buttons have spoken labels; the Hey Beemy switch explains that background listening is not active in this prototype.
- English and Turkish strings are supplied for the new personalization screens and interaction messages. The app language control calls the shared app language setter immediately.
- Forms and dialogs communicate prototype limitations instead of reporting a real account, source connection, export, booking, or deletion where no backend operation exists.
- The facts list can grow beyond the viewport; detail pages use the shared scrolling page. The notification-rules screen is intentionally non-scrolling to match its Figma composition; its layout still needs a small-device visual check.

## Screens included

The Melike screen inventory is: Welcome, Language, Sign up, Verify code, Log in, Forgot password, Permissions and data sources, Voice introduction, Home, Profile, For you, What I learned, Decision twin, Connected sources, Notification and automation rules, Settings and account, and the shared onboarding/auth states identified in the feature README. Sprint 6–7 additions reviewed here are For you, What I learned, Decision twin, Connected sources, Notification and automation rules, and Settings and account.

## Remaining verification

- No iOS simulator or Android device was available to exercise VoiceOver/TalkBack, keyboard focus, Dynamic Type, safe-area insets, or touch-target reachability.
- Screenshot comparison against Figma and the pre-change baseline could not be completed in this environment. Pixel-level spacing, contrast, and clipping therefore remain unverified.
- WCAG contrast ratios have not been calculated. Verify the palette and text contrast in Figma/design tokens before marking the accessibility review fully accepted.
- Confirm modal focus entry/return and screen-reader announcements for confirmation, toast, and changing slider values on-device.
- Check the smallest supported iPhone, a standard iPhone, and a large iPhone in both English and Turkish, including the open keyboard and the rules screen's non-scrolling layout.

## Disposition

BM-060 is **partially reviewed**. Source-level labels, roles, bilingual coverage, and prototype honesty were reviewed for the Sprint 6–7 work. Device and visual criteria remain open pending simulator/device access.
