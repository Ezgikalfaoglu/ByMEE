/**
 * Document tool (BM-042, Eda): prepares a draft (email, cover letter, return request, complaint).
 *
 * - Read only: it writes a draft and never sends it. Sending is send_email, which goes through the
 *   executor and the user's authority (BM-037).
 * - The draft is in the task's document language (TaskDefinition.documentLanguage).
 * - It only uses facts it was given; a missing fact becomes a visible placeholder like [date],
 *   so Beemy never invents details.
 */

import { detectIntent } from '@/agent/extract';
import type { Lang } from '@/types/common';
import type { TaskDefinition } from '@/types/taskDefinition';
import { AGENT_FOR } from './agents';
import type { ReadTool } from './types';

export type DocumentKind = 'email' | 'cover_letter' | 'return_request' | 'complaint';

export type DraftInput = {
  kind?: DocumentKind;
  /** Name of the person or organisation the draft is for. */
  to?: string;
  /** Facts the draft may use, e.g. { order: 'TY-48213', item: 'Running shoes', position: 'Software intern' }. */
  facts?: Record<string, string>;
  /** Name to sign with. */
  sender?: string;
};

export type Draft = {
  kind: DocumentKind;
  lang: Lang;
  title: string;
  subject: string;
  body: string;
  /** Placeholders the user still has to fill in, e.g. ["date"]. Empty when the draft is complete. */
  missing: string[];
  simulated: true;
};

export function kindForDraft(task: Pick<TaskDefinition, 'title' | 'goal'>): DocumentKind {
  const text = `${task.goal} ${task.title}`;
  const intent = detectIntent(text);
  if (intent === 'job') return 'cover_letter';
  if (intent === 'return') return 'return_request';
  if (/\b(complain|complaint)\b|şikayet/i.test(text)) return 'complaint';
  return 'email';
}

type Template = { title: string; subject: string; body: string };

const TEMPLATES: Record<DocumentKind, Record<Lang, Template>> = {
  email: {
    en: {
      title: 'Email draft',
      subject: '{subject}',
      body: 'Hello {to},\n\n{message}\n\nBest regards,\n{sender}',
    },
    tr: {
      title: 'E-posta taslağı',
      subject: '{subject}',
      body: 'Merhaba {to},\n\n{message}\n\nSaygılarımla,\n{sender}',
    },
  },
  cover_letter: {
    en: {
      title: 'Cover letter',
      subject: 'Application for {position}',
      body:
        'Dear {to},\n\nI would like to apply for the {position} position. ' +
        'I am a student of {field}, and my CV is attached.\n\n' +
        'I would be glad to talk about how I can contribute to your team.\n\nKind regards,\n{sender}',
    },
    tr: {
      title: 'Ön yazı',
      subject: '{position} başvurusu',
      body:
        'Sayın {to},\n\n{position} pozisyonuna başvurmak istiyorum. ' +
        '{field} öğrencisiyim; özgeçmişim ektedir.\n\n' +
        'Ekibinize nasıl katkı sağlayabileceğimi konuşmaktan memnuniyet duyarım.\n\nSaygılarımla,\n{sender}',
    },
  },
  return_request: {
    en: {
      title: 'Return request',
      subject: 'Return request for order {order}',
      body:
        'Hello {to},\n\nI would like to return {item} from order {order}. ' +
        'The item is within the return period. Please let me know the next steps.\n\nThank you,\n{sender}',
    },
    tr: {
      title: 'İade talebi',
      subject: '{order} numaralı sipariş için iade talebi',
      body:
        'Merhaba {to},\n\n{order} numaralı siparişimdeki {item} ürününü iade etmek istiyorum. ' +
        'Ürün iade süresi içinde. Sonraki adımları bildirir misiniz?\n\nTeşekkürler,\n{sender}',
    },
  },
  complaint: {
    en: {
      title: 'Complaint',
      subject: 'Complaint about {subject}',
      body: 'Hello {to},\n\nI am writing about {subject}. {message}\n\nI would appreciate a reply.\n\nRegards,\n{sender}',
    },
    tr: {
      title: 'Şikâyet',
      subject: '{subject} hakkında şikâyet',
      body: 'Merhaba {to},\n\n{subject} hakkında yazıyorum. {message}\n\nYanıtınızı rica ederim.\n\nSaygılarımla,\n{sender}',
    },
  },
};

/** Fills {key} from facts; a missing key stays visible as [key] and is reported. */
function fill(template: string, values: Record<string, string>, missing: Set<string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const v = values[key];
    if (v && v.trim()) return v;
    missing.add(key);
    return `[${key}]`;
  });
}

export function draftDocument(task: TaskDefinition, input: DraftInput = {}): Draft {
  const kind = input.kind ?? kindForDraft(task);
  const lang = task.documentLanguage;
  const t = TEMPLATES[kind][lang];
  const values: Record<string, string> = {
    subject: task.title,
    message: task.goal,
    ...input.facts,
    ...(input.to ? { to: input.to } : {}),
    ...(input.sender ? { sender: input.sender } : {}),
  };
  const missing = new Set<string>();
  const subject = fill(t.subject, values, missing);
  const body = fill(t.body, values, missing);
  return { kind, lang, title: t.title, subject, body, missing: [...missing], simulated: true };
}

export const documentTool: ReadTool<DraftInput, Draft> = {
  kind: 'read',
  name: 'draft_document',
  agent: AGENT_FOR.draft_document,
  async run(input, ctx) {
    return { ok: true, data: draftDocument(ctx.task, input), simulated: true };
  },
};
