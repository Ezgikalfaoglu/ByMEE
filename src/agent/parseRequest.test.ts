import { validateTaskDefinition } from '@/types/taskDefinition';
import { parseRequest, parseRequestSync, toTaskDraft, type ParseResult } from './parseRequest';

const now = new Date('2026-12-07T10:00:00+03:00');
const en = (text: string) => parseRequestSync(text, { requestLanguage: 'en', now });
const tr = (text: string) => parseRequestSync(text, { requestLanguage: 'tr', now });

const hard = (r: ParseResult) => r.task.hardConstraints.map((c) => `${c.field} ${c.operator} ${c.value}`);
const labels = (r: ParseResult) => r.facts.map((f) => f.label);

describe('parseRequest · English (BM-027)', () => {
  it('EN-1 table: when, people, place and a per-person limit', () => {
    const r = en('Find a table for four in Kadıköy on Saturday evening, under ₺600 per person');
    expect(r.status).toBe('ready');
    expect(r.intent).toBe('restaurant');
    expect(labels(r)).toEqual(['Sat 20:00', '4 people', 'Kadıköy', '≤ ₺600 / person']);
    expect(hard(r)).toContain('price_per_person lte 600');
  });

  it('EN-2 hotel: date range, nights, wishes as soft preferences, "no flights before 8" as a hard constraint', () => {
    const r = en('Book a hotel in Antalya from June 12 to 15, 2 adults, up to 12.000 lira, sea view and free cancellation, no flights before 8');
    expect(r.status).toBe('ready');
    expect(labels(r)).toEqual(['12–15 Jun · 3 nights', '2 people', 'Antalya', '≤ ₺12.000']);
    expect(hard(r)).toEqual(expect.arrayContaining(['total_price lte 12000', 'departure_time gte 08:00']));
    expect(r.task.softPreferences.map((p) => [p.field, p.rank])).toEqual([['sea_view', 1], ['free_cancel', 2]]);
  });

  it('EN-3 job: hybrid is a hard constraint and the English CV is the document', () => {
    const r = en('Find a hybrid junior data analyst job in Ankara and apply with my English CV');
    expect(r.intent).toBe('job');
    expect(hard(r)).toEqual(expect.arrayContaining(['area eq Ankara', 'work_model eq hybrid']));
    expect(r.task.documents).toEqual(['CV_en.pdf']);
    expect(r.task.allowedActions).toEqual(expect.arrayContaining(['send_email', 'share_data']));
  });

  it('EN-4 bus: from and to', () => {
    const r = en('Bus from Ankara to İzmir on Friday after 17:00, under ₺700');
    expect(hard(r)).toEqual(expect.arrayContaining(['from eq Ankara', 'destination eq İzmir', 'total_price lte 700']));
    expect(r.task.title).toBe('Bus · İzmir');
  });

  it('EN-5 flat: budget and place are required; "near the metro" is a wish', () => {
    const r = en('Find a 2+1 flat in Çankaya up to 22.000 TL near the metro');
    expect(r.status).toBe('ready');
    expect(r.task.softPreferences.map((p) => p.field)).toEqual(['near_metro']);
  });

  it('EN-6 movers: a date is not a number of people; insurance is required', () => {
    const r = en('Book movers for 19 December, no more than 9.000 TL, with insurance');
    expect(labels(r)).toEqual(['19 Dec', '≤ ₺9.000']);
    expect(hard(r)).toEqual(expect.arrayContaining(['insurance eq true', 'total_price lte 9000']));
  });

  it('EN-7 reply: the person is a party in scope, not a place', () => {
    const r = en("Reply to Dr. Aydın's email and say I can send the report by Friday");
    expect(r.intent).toBe('email_reply');
    expect(r.task.partiesInScope.map((p) => p.name)).toEqual(['Dr. Aydın']);
    expect(r.task.allowedActions).toEqual(['draft_document', 'send_email']);
  });

  it('EN-8 meeting with a person', () => {
    const r = en('Move my Thursday meeting with Ayşe to next week');
    expect(r.intent).toBe('meeting');
    expect(r.task.title).toBe('Meeting · Ayşe');
  });

  it('EN-9 missing hard constraint: asks one targeted question and does not start', () => {
    const r = en('Book a table for tonight');
    expect(r.status).toBe('needs_answer');
    expect(r.missing).toEqual(['people']);
    expect(r.question?.en).toBe('For how many people?');
  });

  it('EN-10 conflicting limits: asks which one is the limit', () => {
    const r = en('Find a flight to Antalya, under 2.000 TL and also under 1.500 TL');
    expect(r.status).toBe('needs_answer');
    expect(r.conflicts[0].field).toBe('budget');
    expect(r.question?.en).toBe('You said ₺2.000 and ₺1.500. Which one is the limit?');
  });
});

describe('parseRequest · Türkçe (BM-027)', () => {
  it('TR-1 "en fazla 650 TL" becomes a 650 TRY hard constraint', () => {
    const r = tr("Kadıköy'de yarın akşam 2 kişilik masa bul, en fazla 650 TL");
    const limit = r.task.hardConstraints.find((c) => c.field === 'total_price');
    expect(limit).toMatchObject({ operator: 'lte', value: 650 });
  });

  it('TR-2 masa: kişi başı limit, gün ve saat', () => {
    const r = tr("Kadıköy'de cumartesi akşamı 4 kişilik bir masa bul, kişi başı en fazla 600 TL");
    expect(r.status).toBe('ready');
    expect(labels(r)).toEqual(['Cmt 20:00', '4 kişi', 'Kadıköy', '≤ ₺600 / kişi']);
  });

  it('TR-3 otel: "olsun" ile söylenen istek kesin koşul olur', () => {
    const r = tr("Antalya'da 12-15 Haziran arası otel ayarla, 2 yetişkin, en fazla 12.000 TL, deniz manzarası olsun");
    expect(labels(r)).toEqual(['12–15 Haz · 3 gece', '2 kişi', 'Antalya', '≤ ₺12.000']);
    expect(hard(r)).toContain('sea_view eq true');
  });

  it('TR-4 iş: hibrit ve İngilizce CV', () => {
    const r = tr("Ankara'da hibrit bir junior veri analisti ilanı bul ve İngilizce CV'mle başvur");
    expect(r.task.title).toBe('İş başvurusu · Ankara');
    expect(r.task.documents).toEqual(['CV_en.pdf']);
    expect(r.task.requestLanguage).toBe('tr');
    expect(r.task.documentLanguage).toBe('en');
  });

  it("TR-5 otobüs: Ankara'dan İzmir'e", () => {
    const r = tr("Cuma günü Ankara'dan İzmir'e otobüs bileti bul, en fazla 700 TL");
    expect(hard(r)).toEqual(expect.arrayContaining(['from eq Ankara', 'destination eq İzmir']));
  });

  it('TR-6 kiralık daire', () => {
    const r = tr("Çankaya'da metroya yakın en fazla 22.000 TL'lik 2+1 kiralık daire bul");
    expect(r.intent).toBe('flat');
    expect(r.status).toBe('ready');
    expect(hard(r)).toContain('total_price lte 22000');
  });

  it('TR-7 nakliyeci: sigortalı', () => {
    const r = tr('19 Aralık için sigortalı nakliyeci ayarla, en fazla 9.000 TL');
    expect(labels(r)).toEqual(['19 Ara', '≤ ₺9.000']);
    expect(hard(r)).toContain('insurance eq true');
  });

  it('TR-8 e-posta yanıtı: kişi kapsamda', () => {
    const r = tr("Dr. Aydın'ın mailine cuma gününe kadar raporu gönderebileceğimi yazan bir cevap yaz");
    expect(r.intent).toBe('email_reply');
    expect(r.task.partiesInScope.map((p) => p.name)).toEqual(['Dr. Aydın']);
  });

  it('TR-9 eksik bilgi: tek soru sorar', () => {
    const r = tr('Bir masa ayırt');
    expect(r.status).toBe('needs_answer');
    expect(r.question?.tr).toBe('Ne zaman olsun?');
  });

  it('TR-10 çelişen koşul: hibrit mi uzaktan mı', () => {
    const r = tr("Ankara'da hibrit ya da uzaktan bir staj bul");
    expect(r.status).toBe('needs_answer');
    expect(r.question?.tr).toBe('Hibrit mi, uzaktan mı olsun?');
  });
});

describe('parseRequest · rules (BM-027)', () => {
  it('every ready task passes the BM-004 validation', () => {
    for (const r of [en('Find a table for four in Kadıköy on Saturday evening, under ₺600 per person'), tr('19 Aralık için sigortalı nakliyeci ayarla, en fazla 9.000 TL')]) {
      expect(validateTaskDefinition(r.task).ok).toBe(true);
    }
  });

  it('never gives authority: amount cap is 0 and nothing is shareable until 35 is saved', () => {
    const r = en('Book a hotel in Antalya from June 12 to 15, up to 12.000 lira');
    expect(r.task.amountCap).toBe(0);
    expect(r.task.shareableData).toEqual([]);
  });

  it('asks what to do when there is no goal', () => {
    const r = tr('en fazla 650 TL');
    expect(r.missing).toContain('goal');
    expect(r.question?.tr).toBe('Senin için ne yapayım?');
  });

  it('chip labels follow the app language', () => {
    const r = parseRequestSync('Find a table for four in Kadıköy on Saturday evening', { requestLanguage: 'en', appLanguage: 'tr', now });
    expect(labels(r)).toEqual(['Cmt 20:00', '4 kişi', 'Kadıköy']);
  });

  it('a model only fills gaps: it can add the people count but cannot change what the rules found', async () => {
    const model = jest.fn().mockResolvedValue({ people: 3, place: 'Moda' });
    const r = await parseRequest('Book a table for tonight', { requestLanguage: 'en', now }, model);
    expect(model).toHaveBeenCalledTimes(1);
    expect(r.status).toBe('ready');
    expect(labels(r)).toEqual(['Today 20:00', '3 people', 'Moda']);
    expect(r.task.allowedActions).toEqual(['search', 'compare', 'book', 'share_data']);
  });

  it('does not call the model when the rules already have everything', async () => {
    const model = jest.fn();
    await parseRequest('Find a table for four in Kadıköy on Saturday evening', { requestLanguage: 'en', now }, model);
    expect(model).not.toHaveBeenCalled();
  });

  it('toTaskDraft gives the shape 18 Voice assistant uses', () => {
    const text = 'Find a table for four in Kadıköy on Saturday evening, under ₺600 per person';
    expect(toTaskDraft(en(text), text, 'en')).toMatchObject({
      when: 'Sat 20:00',
      who: '4 people',
      place: 'Kadıköy',
      budget: '≤ ₺600 / person',
      language: 'en',
    });
  });
});
