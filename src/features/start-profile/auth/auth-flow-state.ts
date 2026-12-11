let pendingVerificationEmail = '';

export const decrementResendCountdown = (seconds: number) => Math.max(0, seconds - 1);

/** Keeps the email in memory while the sign-up route hands off to code verification. */
export const getPendingVerificationEmail = () => pendingVerificationEmail;
export function setPendingVerificationEmail(email: string) {
  pendingVerificationEmail = email.trim();
}
export function clearPendingVerificationEmail() {
  pendingVerificationEmail = '';
}
