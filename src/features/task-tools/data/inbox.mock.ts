/**
 * Inbox for 29 Inbox summary (BM-054) and 30 Reply draft (BM-055), Eda.
 *
 * - The sample inbox is Elif's on Tuesday 8 December 2026 (Figma frames 29 and 30): 42 new mails,
 *   3 that ask something (Prof. Hakan, Acme HR, Duppt) and 39 newsletters, receipts and notifications.
 *   Synthetic data; the mails keep their own language (English here) and replies are written in it.
 * - Reading and drafting use the BM-052 messaging tool. "Approve and send" proposes send_email to the
 *   executor (BM-029): allowed → sent; needs approval → 36; blocked → the reason. Nothing sends here.
 * - Every call answers through run('tools', …) like every mock, so loading, error and delay can be tested.
 */

import { propose } from "@/execution";
import type { ProposedAction } from "@/execution/types";
import { registerRequest, runAfterApproval } from "@/features/authority/data/actions.mock";
import { readProposal } from "@/execution";
import { liveInbox, runApproved, LiveGoogleError } from "@/live/google";
import { ensureGoogleStatus } from "@/live/useGoogle";
import { clone, nowIso, run, ServiceError, type Result } from "@/services";
import type { Id, Lang } from "@/types/common";
import type { TaskDefinition } from "@/types/taskDefinition";
import {
  draftReply,
  proposeReply,
  summarizeInbox,
  type InboxSummary,
  type Mail,
  type ReplyDraft,
  type Tone,
} from "@/tools/messaging";

/** The moment the sample inbox is read: Tuesday 8 December 2026, 12:00 Istanbul. */
export const INBOX_NOW = new Date("2026-12-08T09:00:00.000Z");
export const INBOX_TASK_ID = "inbox";
/** Signs the replies (the sample persona, Elif Yılmaz). */
export const SENDER = "Elif";

const L = (lang: Lang, en: string, tr: string) => (lang === "tr" ? tr : en);

export const sampleMails: Mail[] = [
  {
    id: "mail-hakan",
    from: "hakan.demir@university.edu.tr",
    name: "Prof. Hakan",
    subject: "Report deadline",
    body: "Could you send the draft report by Friday 17:00?",
    receivedAt: "2026-12-07T07:40:00.000Z",
    phishing: false,
    kind: "work",
    lang: "en",
    asks: {
      en: "Wants the draft by Friday 17:00.",
      tr: "Taslağı cuma 17:00’ye kadar istiyor.",
    },
    due: "2026-12-11T14:00:00.000Z",
    attachments: ["Report_draft_v2.pdf"],
    answer: {
      full: "Thank you for the reminder. I'll send the draft report on Thursday evening so you have time to review it.",
      short: "I'll send the draft report on Thursday evening.",
    },
  },
  {
    id: "mail-acme",
    from: "hr@acme-software.com",
    name: "Acme HR",
    subject: "Interview time",
    body: "Thanks for applying. Could you pick Tuesday 10:00 or Wednesday 14:00 for the interview?",
    receivedAt: "2026-12-08T06:15:00.000Z",
    phishing: false,
    kind: "work",
    lang: "en",
    asks: {
      en: "Pick Tue 10:00 or Wed 14:00.",
      tr: "Salı 10:00 ya da çarşamba 14:00’ü seç.",
    },
    answer: {
      full: "Thank you for the invitation. Wednesday 14:00 works for me; Tuesday morning I have a class.",
      short: "Wednesday 14:00 works for me.",
    },
  },
  {
    id: "mail-duppt",
    from: "billing@duppt.com",
    name: "Duppt",
    subject: "Invoice question",
    body: "Which address should we put on your invoice: the one on your account or a new one?",
    receivedAt: "2026-12-07T13:20:00.000Z",
    phishing: false,
    kind: "personal",
    lang: "en",
    asks: {
      en: "Asks which address to use.",
      tr: "Hangi adresin kullanılacağını soruyor.",
    },
    answer: {
      full: "Please use the address on my account.",
      short: "The address on my account, please.",
    },
  },
  ...filler(),
];

/** The 39 mails that can wait: 20 newsletters, 12 receipts, 7 notifications. */
function filler(): Mail[] {
  const make = (
    kind: "newsletter" | "receipt" | "notification",
    n: number,
    from: string,
    subject: string,
  ): Mail[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `mail-${kind}-${i + 1}`,
      from,
      subject: `${subject} #${i + 1}`,
      receivedAt: new Date(
        Date.parse("2026-12-08T05:00:00.000Z") - i * 3 * 60 * 60 * 1000,
      ).toISOString(),
      phishing: false,
      kind,
    }));
  return [
    ...make("newsletter", 20, "news@medium.com", "Weekly digest"),
    ...make("receipt", 12, "noreply@trendyol.com", "Your order"),
    ...make("notification", 7, "noreply@github.com", "Notification"),
  ];
}

let mails: Mail[] = clone(sampleMails);
const sent = new Set<Id>();

export function resetInboxMock(list: Mail[] = sampleMails) {
  mails = clone(list);
  pending.clear();
  source = "sample";
  sent.clear();
}

export function readMail(id: Id): Mail | null {
  const m = mails.find((x) => x.id === id);
  return m ? clone(m) : null;
}

/** Mails still open: the ones already answered from 30 drop out of "needs a reply". */
export function readInbox(lang: Lang): InboxSummary {
  syncApprovals();
  return summarizeInbox(
    mails.filter((m) => !sent.has(m.id)),
    inboxNow(),
    lang,
  );
}

/**
 * Where 29 and 30 read from (BM-092/093):
 *   sample   the simulator inbox (research mode, or live mode without Google)
 *   live     the connected Gmail, read through the Beemy server and sorted by the model
 */
export type InboxSource = "sample" | "live";

/** Replies waiting for approval on 36, by mail: mail id → action id. */
const pending = new Map<Id, Id>();

/**
 * Applies the decisions made on 36 (Eda's test, 17 Dec): an approved reply counts as sent, so 29 drops it
 * and 30 says it went; a cancelled one can be sent again. In live mode only the real send marks it
 * (runAfterApproval), so a failed Gmail send is never shown as sent.
 */
function syncApprovals() {
  for (const [mailId, actionId] of pending) {
    const status = readProposal(actionId)?.status;
    if (status === "done") {
      if (source !== "live") sent.add(mailId);
      if (source !== "live" || sent.has(mailId)) pending.delete(mailId);
    } else if (status === "cancelled" || status === "blocked") pending.delete(mailId);
  }
}

/** Where a reply stands: sent, waiting for approval on 36, or still a draft. */
export function replyStatus(mailId: Id): "sent" | "waiting" | "draft" {
  syncApprovals();
  if (sent.has(mailId)) return "sent";
  return pending.has(mailId) ? "waiting" : "draft";
}
let source: InboxSource = "sample";
let liveNow = INBOX_NOW;
export const inboxSource = () => source;
/** "Now" for the relative times on 29: the sample's fixed morning, or the real clock when live. */
export const inboxNow = () => (source === "live" ? liveNow : INBOX_NOW);

/** A live error in the user's language (29 and 30 show it with a retry). */
export function liveErrorText(error: unknown, lang: Lang): string {
  const kind = error instanceof LiveGoogleError ? error.kind : "server";
  switch (kind) {
    case "offline":
      return L(lang, "No connection to the Beemy server. Check your internet and try again.", "Beemy sunucusuna bağlantı yok. İnternetinizi kontrol edip tekrar deneyin.");
    case "revoked":
    case "not_connected":
      return L(lang, "Google access was removed. Connect Google again on Connected sources.", "Google erişimi kaldırılmış. Bağlı kaynaklar ekranından Google’ı yeniden bağlayın.");
    case "not_live":
      return L(lang, "The live session ended. Turn on live mode again in Settings.", "Canlı oturum bitti. Ayarlar’dan canlı modu yeniden açın.");
    case "recipient_not_allowed":
      return L(lang, "This address is not on the demo allow-list, so nothing was sent.", "Bu adres demo izin listesinde değil, hiçbir şey gönderilmedi.");
    case "not_approved":
      return L(lang, "This reply was not approved, so nothing was sent.", "Bu cevap onaylanmadı, hiçbir şey gönderilmedi.");
    default:
      return L(lang, "The server could not answer. Try again in a moment.", "Sunucu yanıt veremedi. Biraz sonra tekrar deneyin.");
  }
}

export async function getInbox(lang: Lang): Promise<Result<InboxSummary>> {
  let status: Awaited<ReturnType<typeof ensureGoogleStatus>> = null;
  try {
    status = await ensureGoogleStatus();
  } catch (error) {
    throw new ServiceError(liveErrorText(error, lang), "tools");
  }
  if (status?.connected) {
    try {
      liveNow = new Date();
      const { mails: live } = await liveInbox({ lang, now: liveNow });
      mails = live;
      // Answered mails stay answered while live (they are still in Gmail); a fresh start clears them.
      if (source !== "live") sent.clear();
      source = "live";
      return { data: readInbox(lang), simulated: false };
    } catch (error) {
      throw new ServiceError(liveErrorText(error, lang), "tools");
    }
  }
  if (source === "live") resetInboxMock();
  source = "sample";
  return run("tools", () => readInbox(lang));
}

export type ReplyLoad = { mail: Mail; draft: ReplyDraft };

export function getReply(
  mailId: Id,
  tone: Tone | undefined,
  lang: Lang,
): Promise<Result<ReplyLoad | null>> {
  return run("tools", () => {
    const mail = readMail(mailId);
    if (!mail || mail.phishing) return null;
    return { mail, draft: draftReply(mail, { tone, sender: SENDER, lang }) };
  });
}

/** The task the replies belong to ("Answer my e-mails"); its authority decides who Beemy may write to. */
export function inboxTask(lang: Lang): TaskDefinition {
  return {
    id: INBOX_TASK_ID,
    title: L(lang, "Inbox", "Gelen kutusu"),
    goal: L(
      lang,
      "Answer the e-mails that need me",
      "Bana gereken e-postaları cevapla",
    ),
    hardConstraints: [],
    softPreferences: [],
    allowedActions: ["search", "draft_document", "send_email"],
    // Live: no party is in scope, so every real reply waits for the user's approval on 36.
    partiesInScope: (source === "live" ? [] : sampleMails)
      .filter((m) => m.asks)
      .map((m) => ({
        id: m.from,
        name: m.name!,
        kind: m.kind === "work" ? "organisation" : "person",
      })),
    shareableData: [],
    documents: [],
    amountCap: 0,
    validFor: "task",
    validUntil: null,
    condition: "B",
    requestLanguage: lang,
    documentLanguage: lang,
    createdAt: inboxNow().toISOString(),
  };
}

export type SendOutcome =
  /** The executor allowed it: the reply is sent (simulated). */
  | { kind: "sent"; actionId: Id }
  /** The user approves on 36 first. */
  | { kind: "approve"; actionId: Id }
  | { kind: "blocked"; actionId: Id; reason: string };

/**
 * "Approve and send": the edited text is what goes out. The executor decides; the id is the same for
 * the same mail, so pressing twice never sends twice.
 */
export async function sendReply(
  draft: ReplyDraft,
  editedBody: string,
  lang: Lang,
): Promise<Result<SendOutcome>> {
  const mail = readMail(draft.mailId);
  if (!mail) throw new Error(`Unknown mail ${draft.mailId}`);
  const task = inboxTask(lang);
  const body = editedBody.trim() || draft.body;
  // The user may have written the answer over the [your answer] placeholder.
  const final: ReplyDraft = {
    ...draft,
    body,
    missing: /\[(your answer|cevabın)\]/.test(body) ? ["answer"] : [],
  };
  const action: ProposedAction = proposeReply(final, mail, { task, lang });
  const live = source === "live";
  if (live) action.payload = { ...action.payload, simulated: false };
  const { data: decision } = await propose(action);

  if (decision.result === "needs_approval") {
    pending.set(mail.id, action.id);
    // Live: approving on 36 sends the real e-mail through the server (never before).
    if (live)
      runAfterApproval(action.id, async () => {
        try {
          await runApproved(action.id);
          sent.add(mail.id);
        } catch (error) {
          throw new ServiceError(liveErrorText(error, lang), "execution");
        }
      });
    registerRequest(
      {
        id: action.id,
        taskId: task.id,
        taskTitle: task.title,
        step: { index: 2, total: 2 },
        kind: "send",
        summary: L(lang, `Reply to ${final.name}`, `${final.name} için cevap`),
        what: final.subject,
        to: final.to,
        file: final.attachments[0] ?? null,
        lastCheckAt: nowIso(),
        lastCheckNote: L(
          lang,
          "address checked, same as the sender",
          "adres kontrol edildi, gönderenle aynı",
        ),
        lastCheckOk: true,
        status: "proposed",
      },
      action,
    );
    return { data: { kind: "approve", actionId: action.id }, simulated: !live };
  }
  if (decision.result === "blocked")
    return {
      data: { kind: "blocked", actionId: action.id, reason: decision.reason },
      simulated: !live,
    };
  if (live) {
    try {
      await runApproved(action.id);
    } catch (error) {
      return { data: { kind: "blocked", actionId: action.id, reason: liveErrorText(error, lang) }, simulated: false };
    }
  }
  sent.add(mail.id);
  return { data: { kind: "sent", actionId: action.id }, simulated: !live };
}
