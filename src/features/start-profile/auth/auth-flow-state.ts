import { getStoredPendingEmail, setStoredPendingEmail } from '@/storage/settings';

let pendingVerificationEmail = '';

export const decrementResendCountdown = (seconds: number) => Math.max(0, seconds - 1);

/**
 * Keeps the email in memory while the sign-up route hands off to code verification.
 * It is also saved on the device, so an app reload on 04 Verify does not lose it.
 */
export const getPendingVerificationEmail = () => pendingVerificationEmail;
export function setPendingVerificationEmail(email: string) {
  pendingVerificationEmail = email.trim();
  void setStoredPendingEmail(pendingVerificationEmail);
}
export function clearPendingVerificationEmail() {
  pendingVerificationEmail = '';
  void setStoredPendingEmail('');
}
/** Reads the saved email back after a reload; memory wins when it is already set. */
export async function loadPendingVerificationEmail(): Promise<string> {
  if (!pendingVerificationEmail) pendingVerificationEmail = (await getStoredPendingEmail()).trim();
  return pendingVerificationEmail;
}
