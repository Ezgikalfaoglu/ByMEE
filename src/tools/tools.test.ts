import { parseRequestSync } from '@/agent/parseRequest';
import { planTask, runPlan } from '@/agent/planner';
import { configureExecutor, proposeNow, resetExecutor } from '@/execution';
import { sim, type World } from '@/sim';
import type { TaskDefinition } from '@/types/taskDefinition';
import { buildComparison, compareTool, rankOptions, type Comparison } from './compare';
import { documentTool, draftDocument, kindForDraft } from './documents';
import { createRegistry, tools } from './registry';
import { findOptions, kindForTask, searchTool, type SearchOption } from './search';
import { trackTool } from './tracking';

const now = new Date('2026-12-07T10:00:00+03:00');
const parse = (text: string, lang: 'en' | 'tr' = 'en') => parseRequestSync(text, { requestLanguage: lang, now, id: 'task-1' }).task;

/** A small fixed world, so the numbers in the tests do not depend on the seed. */
const world = (): World => ({
  ...sim.reset(1),
  hotels: [
    { id: 'h1', name: 'Kervan', city: 'Antalya', pricePerNight: 3000, seaView: true, freeCancel: true, roomsLeft: 2 },
    { id: 'h2', name: 'Sealife', city: 'Antalya', pricePerNight: 2500, seaView: false, freeCancel: true, roomsLeft: 4 },
    { id: 'h3', name: 'Rixos', city: 'Antalya', pricePerNight: 4600, seaView: true, freeCancel: false, roomsLeft: 1 },
    { id: 'h4', name: 'Blue Bay', city: 'Antalya', pricePerNight: 2000, seaView: true, freeCancel: true, roomsLeft: 0 },
  ],
});

const hotelTask = (patch: Partial<TaskDefinition> = {}): TaskDefinition => ({
  ...parse('Book a hotel in Antalya with sea view and free cancellation'),
  hardConstraints: [{ id: 'hc-1', field: 'total_price', operator: 'lte', value: 9000, label: 'Max ₺9.000' }],
  softPreferences: [
    { id: 'sp-1', field: 'sea_view', value: true, rank: 1, label: 'Sea view' },
    { id: 'sp-2', field: 'free_cancel', value: true, rank: 2, label: 'Free cancellation' },
  ],
  ...patch,
});

describe('search (BM-042)', () => {
  it('finds the kind of option from the task text, in English and Turkish', () => {
    expect(kindForTask(parse('Book a hotel in Antalya for 3 nights'))).toBe('hotel');
    expect(kindForTask(parse('Antalya için 3 gece otel bul', 'tr'))).toBe('hotel');
    expect(kindForTask(parse('Find a flight to Antalya on Friday'))).toBe('flight');
    expect(kindForTask(parse('Find a table for four in Kadıköy'))).toBeNull();
  });

  it('returns every option, sold out ones marked unavailable, all simulated', async () => {
    const res = await searchTool.run({ world: world() }, { task: hotelTask(), lang: 'en' });
    expect(res.ok).toBe(true);
    const data = (res as { data: SearchOption[] }).data;
    expect(data.map((o) => o.name)).toEqual(['Kervan', 'Sealife', 'Rixos', 'Blue Bay']);
    expect(data.find((o) => o.id === 'h4')?.available).toBe(false);
    expect(data.every((o) => o.simulated)).toBe(true);
  });

  it('a task the simulator has nothing for gives an empty list, not an error', async () => {
    const res = await searchTool.run({}, { task: parse('Find a table for four in Kadıköy'), lang: 'en' });
    expect(res).toEqual({ ok: true, data: [], simulated: true });
  });

  it('reads the world without changing it', async () => {
    sim.reset(7);
    const before = sim.world();
    await searchTool.run({}, { task: hotelTask(), lang: 'en' });
    expect(sim.world()).toEqual(before);
  });
});

describe('compare (BM-042)', () => {
  const options = () => findOptions(world(), 'hotel');

  it('the best match keeps every hard rule; wishes and price decide the order', () => {
    const ranked = rankOptions(options(), hotelTask(), { nights: 3 });
    expect(ranked.map((o) => o.name)).toEqual(['Kervan', 'Sealife', 'Blue Bay', 'Rixos']);
    expect(ranked[0]).toMatchObject({ fits: true, total: 9000, reasons: ['Sea view', 'Free cancellation'] });
  });

  it('over budget breaks a hard rule: kept in the list, marked, never best', () => {
    const rixos = rankOptions(options(), hotelTask(), { nights: 3 }).find((o) => o.name === 'Rixos')!;
    expect(rixos).toMatchObject({ fits: false, overBudget: true, violations: ['Max ₺9.000'] });
    expect(rixos.match).toBeLessThan(60);
  });

  it('a sold out option never fits, even if it is the cheapest', () => {
    const blueBay = rankOptions(options(), hotelTask(), { nights: 3 }).find((o) => o.name === 'Blue Bay')!;
    expect(blueBay.fits).toBe(false);
  });

  it('builds the comparison table with the best values marked and a summary', () => {
    const cmp = buildComparison(rankOptions(options(), hotelTask(), { nights: 3 }), 'en');
    expect(cmp.bestId).toBe('h1');
    // Simulator hotels have no rating or beach distance: those rows are left out.
    expect(cmp.rows.map((r) => r.label)).toEqual(['Price', 'Sea view', 'Free cancel', 'Match']);
    const sea = cmp.rows.find((r) => r.field === 'sea_view')!;
    expect(sea.cells.h2).toEqual({ text: 'No', bad: true, best: false });
    expect(cmp.rows.find((r) => r.field === 'price')!.cells.h3.bad).toBe(true);
    expect(cmp.summary).toBe('Kervan wins on 3 of 4.');
    expect(cmp.wins).toBe(3);
  });

  it('writes the table in Turkish', () => {
    const cmp = buildComparison(rankOptions(options(), hotelTask(), { nights: 3 }), 'tr');
    expect(cmp.rows[1].label).toBe('Deniz manzarası');
    expect(cmp.rows[1].cells.h2.text).toBe('Yok');
    expect(cmp.summary).toBe('Kervan, 4 kriterin 3 tanesinde önde.');
  });

  it('shows rating and minutes to the beach when the options have them (25)', () => {
    const withFacts = options().map((o, i) => ({ ...o, facts: { ...o.facts, rating: 4 + i / 10, beach_minutes: 2 + i } }));
    const en = buildComparison(rankOptions(withFacts, hotelTask(), { nights: 3 }), 'en');
    expect(en.rows.map((r) => r.field)).toEqual(['price', 'sea_view', 'rating', 'free_cancel', 'beach_minutes', 'match']);
    const beach = en.rows.find((r) => r.field === 'beach_minutes')!;
    expect(Object.values(beach.cells).map((c) => c.text)).toContain('2 min');
    expect(Object.values(en.rows.find((r) => r.field === 'rating')!.cells).map((c) => c.text)).toContain('4.0');
    const tr = buildComparison(rankOptions(withFacts, hotelTask(), { nights: 3 }), 'tr');
    expect(Object.values(tr.rows.find((r) => r.field === 'beach_minutes')!.cells).map((c) => c.text)).toContain('2 dk');
  });

  it('nothing fits: no best option and no summary', () => {
    const task = hotelTask({ hardConstraints: [{ id: 'hc-1', field: 'total_price', operator: 'lte', value: 1000, label: 'Max ₺1.000' }] });
    const cmp = buildComparison(rankOptions(options(), task, { nights: 3 }), 'en');
    expect(cmp.bestId).toBeNull();
    expect(cmp.wins).toBe(0);
    expect(cmp.summary).toBe('');
  });

  it('takes the options from the previous step when the planner runs it', async () => {
    const res = await compareTool.run({ previous: options(), nights: 3 }, { task: hotelTask(), lang: 'en' });
    expect(res.ok && (res.data as Comparison).bestId).toBe('h1');
  });
});

describe('draft_document (BM-042)', () => {
  it('picks the kind of draft from the task', () => {
    expect(kindForDraft(parse('Apply to the software internship at Acme'))).toBe('cover_letter');
    expect(kindForDraft(parse('Return the running shoes I bought'))).toBe('return_request');
    expect(kindForDraft(parse("Reply to Dr. Aydın's email"))).toBe('email');
  });

  it('writes in the document language and fills only the facts it was given', () => {
    const task = { ...parse('Return the running shoes I bought'), documentLanguage: 'tr' as const };
    const draft = draftDocument(task, { to: 'Trendyol', facts: { order: 'TY-48213', item: 'koşu ayakkabısı' }, sender: 'Elif' });
    expect(draft.title).toBe('İade talebi');
    expect(draft.subject).toBe('TY-48213 numaralı sipariş için iade talebi');
    expect(draft.body).toContain('koşu ayakkabısı');
    expect(draft.missing).toEqual([]);
  });

  it('never invents a missing fact: it leaves a visible placeholder', async () => {
    const res = await documentTool.run({ to: 'Acme HR' }, { task: parse('Apply to the software internship at Acme'), lang: 'en' });
    expect(res.ok).toBe(true);
    const draft = (res as { data: ReturnType<typeof draftDocument> }).data;
    expect(draft.body).toContain('[position]');
    expect(draft.missing).toEqual(expect.arrayContaining(['position', 'field', 'sender']));
  });
});

describe('registry and planner (BM-042 + BM-033)', () => {
  beforeEach(() => {
    resetExecutor();
    configureExecutor({ condition: 'B', now: () => now, getRule: () => null });
  });

  it('the app registry has the simulated search, compare, document and track tools', async () => {
    expect(tools.read.search).toBe(searchTool);
    expect(tools.read.compare).toBe(compareTool);
    expect(tools.read.draft_document).toBe(documentTool);
    expect(tools.read.track).toBe(trackTool);
    const track = await createRegistry().read.track!.run({}, { task: hotelTask(), lang: 'en' });
    expect(track).toEqual({ ok: true, data: [], simulated: true });
  });

  it('search feeds compare in a real plan run', async () => {
    sim.reset(1);
    const task = hotelTask();
    const run = await runPlan(planTask(task), task, { propose: proposeNow, details: () => ({ title: 'Book' }) });
    const compareStep = planTask(task).steps.findIndex((s) => s.action === 'compare');
    const cmp = run.steps[compareStep].output as Comparison;
    expect(cmp.kind).toBe('hotel');
    expect(cmp.options).toHaveLength(sim.world().hotels.length);
  });
});
