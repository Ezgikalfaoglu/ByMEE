/**
 * "While you were away": the personal notes Beemy leaves at the bottom of Home
 * (17 Dec: Ezgi asked for something personal there, like a chat). Each note is
 * one tap away from a chat with Beemy about it, where Beemy explains and offers
 * a next step. Demo data only: the spend, the emails and the subscription are invented.
 * Nothing here changes anything for real; the replies say what Beemy would do and ask first.
 */
import { clone } from '@/services';
import type { Id, Lang } from '@/types/common';
import { bi, localize, type Bi, type Raw } from '../../authority/lib/localize';

export type FeedTone = 'done' | 'money' | 'mail' | 'calendar';

export type FeedItem = {
  id: Id;
  tone: FeedTone;
  /** Short line in bold, e.g. "While you were away". */
  title: string;
  /** What Beemy says on Home. */
  text: string;
  /** e.g. "2 h ago". */
  when: string;
  /** The chat it opens. */
  chatId: Id;
};

type Script = { opening: Bi; quick: Bi[]; replies: { words: string[]; text: Bi }[] };

const FEED: (Raw<Omit<FeedItem, 'chatId'>> & { script: Script })[] = [
  {
    id: 'away',
    tone: 'done',
    title: bi('While you were away', 'Sen yokken'),
    text: bi('I did 3 things for you. One needs a quick look.', 'Senin için 3 şey yaptım. Birine hızlıca bakman gerek.'),
    when: bi('2 h ago', '2 sa önce'),
    script: {
      opening: bi(
        "While you were away I:\n• moved your dentist reminder to Thursday 10:00, because Wednesday clashed with your class\n• drafted replies to Melike and Hakan Hoca (not sent)\n• found the internship posting closes on Friday\nThe dentist move is the one to check. Keep it?",
        "Sen yokken:\n• diş hekimi hatırlatmanı Perşembe 10.00'a aldım, çünkü Çarşamba dersinle çakışıyordu\n• Melike ve Hakan Hoca için yanıt taslakları hazırladım (gönderilmedi)\n• staj ilanının Cuma kapandığını gördüm\nKontrol etmen gereken diş hekimi değişikliği. Böyle kalsın mı?",
      ),
      quick: [bi('Keep it', 'Kalsın'), bi('Undo the dentist move', 'Diş hekimini geri al'), bi('Show the drafts', 'Taslakları göster')],
      replies: [
        { words: ['keep', 'kalsın', 'kalsin'], text: bi('Done. The dentist stays on Thursday at 10:00.', 'Tamam. Diş hekimi Perşembe 10.00’da kalıyor.') },
        { words: ['undo', 'geri'], text: bi('I put the dentist back on Wednesday at 15:00. It still clashes with your class, so I will remind you an hour before.', 'Diş hekimini Çarşamba 15.00’a geri aldım. Dersinle hâlâ çakışıyor, bir saat önce hatırlatacağım.') },
        { words: ['drafts', 'draft', 'taslak', 'taslakları'], text: bi('Melike: "Sure, I can review the PR tonight." Hakan Hoca: "Thank you, I will send the report on Friday." Both wait for you to send them.', 'Melike: "Tabii, PR’a bu akşam bakarım." Hakan Hoca: "Teşekkürler, raporu Cuma gönderirim." İkisi de göndermen için bekliyor.') },
      ],
    },
  },
  {
    id: 'card',
    tone: 'money',
    title: bi('Card spend this month', 'Bu ayki kart harcaman'),
    text: bi('₺8.420 so far, 18% more than November. Most of it went to food delivery.', 'Şu ana kadar ₺8.420, Kasım’dan %18 fazla. En çok yemek siparişine gitti.'),
    when: bi('Today', 'Bugün'),
    script: {
      opening: bi(
        'Your card spend this month is ₺8.420, 18% more than November.\n• Food delivery: ₺3.150\n• Groceries: ₺2.240\n• Transport: ₺1.180\n• Other: ₺1.850\nWant me to set a monthly alert at ₺7.000?',
        'Bu ayki kart harcaman ₺8.420, Kasım’dan %18 fazla.\n• Yemek siparişi: ₺3.150\n• Market: ₺2.240\n• Ulaşım: ₺1.180\n• Diğer: ₺1.850\nAylık ₺7.000’de uyarı kurayım mı?',
      ),
      quick: [bi('Set the alert', 'Uyarıyı kur'), bi('Not now', 'Şimdi değil')],
      replies: [
        { words: ['alert', 'set', 'uyarı', 'uyarıyı', 'kur'], text: bi('Alert set: I will tell you when this month passes ₺7.000.', 'Uyarı kuruldu: bu ay ₺7.000’i geçince sana haber vereceğim.') },
        { words: ['not', 'değil', 'later'], text: bi('OK. I will show you the total again at the end of the month.', 'Tamam. Ay sonunda toplamı tekrar göstereceğim.') },
      ],
    },
  },
  {
    id: 'subscription',
    tone: 'mail',
    title: bi('I checked your latest emails', 'Son e-postalarına baktım'),
    text: bi('StreamBox Premium renews on Dec 20 for ₺229. You have not used it in 6 weeks. Pause it?', 'StreamBox Premium 20 Aralık’ta ₺229’a yenileniyor. 6 haftadır kullanmadın. Durdurayım mı?'),
    when: bi('1 h ago', '1 sa önce'),
    script: {
      opening: bi(
        'StreamBox Premium renews on December 20 for ₺229 a month. The renewal email came this morning, and you have not watched anything for 6 weeks. Pausing saves ₺229 a month. Should I pause it?',
        'StreamBox Premium 20 Aralık’ta aylık ₺229’a yenileniyor. Yenileme e-postası bu sabah geldi ve 6 haftadır bir şey izlemedin. Durdurursan ayda ₺229 kalır. Durdurayım mı?',
      ),
      quick: [bi('Pause it', 'Durdur'), bi('Keep it', 'Devam etsin')],
      replies: [
        { words: ['pause', 'durdur'], text: bi('Paused from December 20 (demo). You will not be charged ₺229, and you can turn it back on any time.', '20 Aralık’tan itibaren durduruldu (demo). ₺229 çekilmeyecek, istediğin zaman tekrar açabilirsin.') },
        { words: ['keep', 'devam'], text: bi('OK, StreamBox stays on. I will not ask again this month.', 'Tamam, StreamBox açık kalıyor. Bu ay bir daha sormayacağım.') },
      ],
    },
  },
  {
    id: 'calendar',
    tone: 'calendar',
    title: bi('Tomorrow', 'Yarın'),
    text: bi('Your 09:30 team call clashes with the bus to campus. Move the call to 10:30?', '09.30 ekip görüşmen kampüs servisiyle çakışıyor. Görüşmeyi 10.30’a alayım mı?'),
    when: bi('Just now', 'Az önce'),
    script: {
      opening: bi(
        'Tomorrow your 09:30 team call clashes with the 09:15 bus to campus. Everyone on the call is free at 10:30. Should I move it and tell the team?',
        'Yarın 09.30 ekip görüşmen 09.15 kampüs servisiyle çakışıyor. Görüşmedeki herkes 10.30’da boş. Görüşmeyi taşıyıp ekibe haber vereyim mi?',
      ),
      quick: [bi('Move it to 10:30', '10.30’a al'), bi('Leave it', 'Bırak')],
      replies: [
        { words: ['move', '10:30', 'al'], text: bi('Moved to 10:30 (demo). I drafted a short note to the team; it waits for you to send it.', '10.30’a alındı (demo). Ekibe kısa bir not hazırladım; göndermen için bekliyor.') },
        { words: ['leave', 'bırak'], text: bi('OK, the call stays at 09:30. I will remind you at 09:00 to join from the bus.', 'Tamam, görüşme 09.30’da kalıyor. Servisten katılman için 09.00’da hatırlatacağım.') },
      ],
    },
  },
];

const chatIdOf = (id: Id) => `beemy-${id}`;

/** The notes on Home, newest first as the demo shows them. */
export function getBeemyFeed(lang: Lang = 'en'): FeedItem[] {
  return FEED.map(({ script: _script, ...item }) => localize<FeedItem>({ ...clone(item), chatId: chatIdOf(item.id as Id) }, lang));
}

const scriptFor = (chatId: Id): Script | null => FEED.find((f) => chatIdOf(f.id as Id) === chatId)?.script ?? null;

/** Beemy's first message in a note's chat, with the quick replies under it. */
export function feedOpening(chatId: Id): { text: Bi; quickReplies: Bi[] } | null {
  const script = scriptFor(chatId);
  return script ? { text: clone(script.opening), quickReplies: clone(script.quick) } : null;
}

/** Beemy's answer to a reply in a note's chat; null when the words fit none of its answers. */
export function feedReply(chatId: Id, text: string): { text: Bi } | null {
  const script = scriptFor(chatId);
  if (!script) return null;
  const lower = text.toLocaleLowerCase('tr');
  const hit = script.replies.find((r) => r.words.some((w) => lower.includes(w)));
  return hit ? { text: clone(hit.text) } : null;
}
