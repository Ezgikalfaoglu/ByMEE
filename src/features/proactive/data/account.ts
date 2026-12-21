import { isDemo } from '@/edition';
import { useSyncExternalStore } from 'react';
import { loadSetting, saveSetting } from '@/storage/settings';

/**
 * v5.5 (22 Dec, Ezgi): the simple Profile. Linked cards and notification choices, kept on the device.
 * A card keeps only its brand, last four digits and expiry date: the full number is never stored or
 * sent anywhere (this is a prototype; no payment service is connected).
 */
export type Brand = 'visa' | 'mastercard' | 'troy' | 'amex' | 'card';
export type Card = { id: string; brand: Brand; last4: string; exp: string };
export type Notify = { done: boolean; asks: boolean; morning: boolean };
type Account = { cards: Card[]; notify: Notify };

const KEY = 'beemy.account.v1';
const fresh = (): Account => ({ cards: isDemo ? [{ id: 'c1', brand: 'visa', last4: '4417', exp: '08/28' }] : [], notify: { done: true, asks: true, morning: true } });
let state: Account = fresh();
const listeners = new Set<() => void>();
const emit = () => {
  listeners.forEach((l) => l());
  void saveSetting(KEY, JSON.stringify(state));
};

let loaded = false;
export async function loadAccount() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await loadSetting(KEY);
    if (raw) {
      state = { ...fresh(), ...JSON.parse(raw) };
      listeners.forEach((l) => l());
    }
  } catch {
    // keep the defaults
  }
}

export function brandOf(digits: string): Brand {
  if (/^4/.test(digits)) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'mastercard';
  if (/^9792/.test(digits)) return 'troy';
  if (/^3[47]/.test(digits)) return 'amex';
  return 'card';
}

/** Luhn check, so a typo is caught before Beemy says the card is linked. */
export function cardNumberOk(raw: string): boolean {
  const d = raw.replace(/\D/g, '');
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

/** MM/YY, not in the past. */
export function expiryOk(exp: string, now = new Date()): boolean {
  const m = exp.match(/^(\d{2})\s*\/\s*(\d{2})$/);
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
}

/** Links a card: keeps only brand, last four and expiry. Returns null when the number or date is wrong. */
export function addCard(number: string, exp: string): Card | null {
  const d = number.replace(/\D/g, '');
  if (!cardNumberOk(d) || !expiryOk(exp)) return null;
  const card: Card = { id: `c${Date.now()}`, brand: brandOf(d), last4: d.slice(-4), exp: exp.replace(/\s/g, '') };
  state = { ...state, cards: [...state.cards, card] };
  emit();
  return card;
}
export function removeCard(id: string) {
  state = { ...state, cards: state.cards.filter((c) => c.id !== id) };
  emit();
}
export function setNotify(key: keyof Notify, on: boolean) {
  state = { ...state, notify: { ...state.notify, [key]: on } };
  emit();
}
export function resetAccount() {
  state = fresh();
  loaded = false;
  listeners.forEach((l) => l());
}
export const readAccount = () => state;

export function useAccount() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}
