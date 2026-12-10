/**
 * What 29 Inbox summary (BM-054) shows, built from the BM-052 messaging tool's summary.
 * Pure functions: the screen passes `t` from useI18n, so both languages come from en.json / tr.json.
 */

import { dayKey } from "@/tools/calendar";
import type { InboxSummary, TriagedMail, Urgency } from "@/tools/messaging";
import type { Id } from "@/types/common";

type T = (key: string, vars?: Record<string, string | number>) => string;

export type InboxCardView = {
  id: Id;
  urgency: Urgency;
  /** "Urgent" / "Reply". */
  pill: string;
  /** "Due Friday" / "Today" / "Yesterday" / "Monday". */
  when: string;
  /** "Prof. Hakan · Report deadline". */
  heading: string;
  /** One line in the app language: what they want. */
  summary: string;
  a11y: string;
};

export type InboxView = {
  title: string;
  subtitle: string;
  cards: InboxCardView[];
  /** "39 can wait: newsletters, receipts, notifications". Empty when nothing waits. */
  canWait: string;
  /** "1 looks like phishing. I didn't open it." Empty when none. */
  suspicious: string;
  /** "Draft all 3 replies", or null when nothing needs a reply. */
  draftAll: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

/** Weekday of an Istanbul calendar day ("2026-12-11" → "fri"). */
const weekday = (day: string) =>
  WEEKDAYS[new Date(`${day}T12:00:00.000Z`).getUTCDay()];

/** "Today" / "Yesterday" / weekday within a week / "7 Dec" style date (Istanbul days). */
export function receivedLabel(iso: string, now: Date, t: T): string {
  const day = dayKey(iso);
  const today = dayKey(now.toISOString());
  const diff = Math.round((Date.parse(today) - Date.parse(day)) / DAY_MS);
  if (diff <= 0) return t("inbox.when.today");
  if (diff === 1) return t("inbox.when.yesterday");
  if (diff < 7) return t(`inbox.day.${weekday(day)}`);
  return t("inbox.when.date", {
    day: Number(day.slice(8, 10)),
    month: t(`inbox.month.${Number(day.slice(5, 7))}`),
  });
}

/** "Due Friday" / "Due today" / "Due tomorrow". */
export function dueLabel(iso: string, now: Date, t: T): string {
  const day = dayKey(iso);
  const diff = Math.round(
    (Date.parse(day) - Date.parse(dayKey(now.toISOString()))) / DAY_MS,
  );
  if (diff <= 0) return t("inbox.due.today");
  if (diff === 1) return t("inbox.due.tomorrow");
  return t("inbox.due.day", { day: t(`inbox.day.${weekday(day)}`) });
}

export function inboxCardView(
  item: TriagedMail,
  now: Date,
  t: T,
): InboxCardView {
  const pill =
    item.urgency === "urgent" ? t("inbox.pill.urgent") : t("inbox.pill.reply");
  const when =
    item.urgency === "urgent" && item.mail.due
      ? dueLabel(item.mail.due, now, t)
      : receivedLabel(item.mail.receivedAt, now, t);
  const heading = `${item.name} · ${item.mail.subject}`;
  return {
    id: item.mail.id,
    urgency: item.urgency,
    pill,
    when,
    heading,
    summary: item.summary,
    a11y: t("inbox.cardA11y", { pill, heading, summary: item.summary, when }),
  };
}

export function inboxView(summary: InboxSummary, now: Date, t: T): InboxView {
  const n = summary.needReply.length;
  const title =
    n === 0
      ? t("inbox.title.none")
      : t(n === 1 ? "inbox.title.one" : "inbox.title.many", { n });
  const kinds = summary.canWaitKinds
    .map((k) => t(`inbox.kind.${k}`))
    .join(", ");
  const s = summary.suspicious.length;
  return {
    title,
    subtitle: t("inbox.subtitle", {
      read: summary.read,
      wait: summary.canWait,
    }),
    cards: summary.needReply.map((item) => inboxCardView(item, now, t)),
    canWait: summary.canWait
      ? kinds
        ? t("inbox.canWait", { n: summary.canWait, kinds })
        : t("inbox.canWaitPlain", { n: summary.canWait })
      : "",
    suspicious: s
      ? t(s === 1 ? "inbox.suspicious.one" : "inbox.suspicious.many", { n: s })
      : "",
    draftAll:
      n === 0
        ? null
        : n === 1
          ? t("inbox.draftOne")
          : t("inbox.draftAll", { n }),
  };
}
