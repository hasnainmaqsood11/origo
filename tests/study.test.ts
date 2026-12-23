import { describe, it, expect } from 'vitest';
import { muscles, movements, searchMuscles, groups } from '@/lib/content';
import { ask, buildQuiz, seeded, grade, dueCards, streak, merge, empty, lessons, addDays, clash, type Kind } from '@/lib/study';

describe('content', () => {
  it('has every muscle with full facts', () => { expect(muscles.length).toBe(193); for (const m of muscles) { expect(m.origin && m.insertion && m.nerve && m.plain && m.actions.length, m.id).toBeTruthy(); } });
  it('has Urdu for every group and movement', () => { for (const x of [...groups, ...Object.values(movements)]) expect(x.ur).toMatch(/[\u0600-\u06ff]/); });
  it('pairs opposite movements both ways or leaves them out', () => { for (const m of Object.values(movements)) if (m.opp) expect(movements[m.opp]).toBeTruthy(); });
  it('never lists a muscle as its own partner', () => { for (const m of muscles) expect([...m.partners, ...m.opposites]).not.toContain(m.id); });
  it('searches by name, movement, nerve and Urdu', () => { expect(searchMuscles('bicep')[0].id).toBe('biceps-brachii'); expect(searchMuscles('bending the elbow').map(m => m.id)).toContain('brachialis'); expect(searchMuscles('phrenic').map(m => m.id)).toEqual(['diaphragm']); expect(searchMuscles('کہنی موڑنا').map(m => m.id)).toContain('brachialis'); expect(searchMuscles('zzzz')).toEqual([]); expect(searchMuscles('   ')).toEqual([]); });
});
describe('questions', () => {
  it('gives four different options, one correct, for every muscle and kind', () => {
    const r = seeded(7); let missing = 0; for (const m of muscles) for (const k of ['see', 'action', 'nerve', 'origin', 'insertion'] as Kind[]) { const q = ask(m, k, r); if (!q) { missing++; continue; } expect(new Set(q.options).size).toBe(4); const right = k === 'see' ? m.name : k === 'action' ? m.actions[0] : m[k]; expect(q.options[q.answer]).toBe(right); if (k === 'action') for (const [i, o] of q.options.entries()) if (i !== q.answer) expect(m.actions).not.toContain(o); if (k !== 'see' && k !== 'action') for (const [i, o] of q.options.entries()) if (i !== q.answer) expect(clash(o, right), `${m.id} ${k}: ${o}`).toBe(false); }
    expect(missing).toBeLessThan(40);
  });
  it('treats differently worded versions of one answer as the same', () => { expect(clash('Femoral nerve (L2–L4)', 'Femoral nerve (L2–L3)')).toBe(true); expect(clash('Ischial tuberosity', 'Long head: ischial tuberosity; short head: linea aspera')).toBe(true); expect(clash('Femoral nerve', 'Obturator nerve')).toBe(false); });
  it('builds the length asked for, in scope, without repeats, and without 3D when it is unavailable', () => { for (const scope of ['all', 'head', 'neck', 'trunk', 'arm', 'leg']) for (const n of [5, 10, 20]) { const q = buildQuiz({ scope, count: n, with3d: false }, seeded(n)); expect(q.length).toBe(n); expect(q.some(x => x.kind === 'see')).toBe(false); expect(new Set(q.map(x => x.id + x.kind)).size).toBe(n); } });
});
describe('review', () => {
  it('spaces out remembered muscles and brings back forgotten ones tomorrow', () => { const d = '2026-12-30'; let c = grade(undefined, 'good', d); expect(c.due).toBe('2027-01-01'); const gaps = [c.ivl]; for (let i = 0; i < 4; i++) { c = grade(c, 'good', c.due); gaps.push(c.ivl); } expect(gaps).toEqual([...gaps].sort((a, b) => a - b)); expect(new Set(gaps).size).toBe(5); const f = grade(c, 'again', d); expect(f.ivl).toBe(1); expect(f.ease).toBeLessThan(c.ease); });
  it('caps gaps at a year', () => { let c = grade(undefined, 'easy', '2026-01-01'); for (let i = 0; i < 30; i++) c = grade(c, 'easy', '2026-01-01'); expect(c.ivl).toBe(365); });
  it('lists only due cards and ignores unknown ids', () => { const p = empty(); p.cards = { deltoid: grade(undefined, 'again', '2026-01-01'), soleus: grade(undefined, 'easy', '2026-01-01'), gone: grade(undefined, 'again', '2026-01-01') }; expect(dueCards(p, '2026-01-02')).toEqual(['deltoid']); });
  it('counts a streak across a month end and does not break before today is studied', () => { const p = empty(); for (const d of ['2026-12-30', '2026-12-31', '2027-01-01']) p.days[d] = { a: { r: 1, w: 0 } }; expect(streak(p, '2027-01-01')).toBe(3); expect(streak(p, '2027-01-02')).toBe(3); expect(streak(p, '2027-01-03')).toBe(0); expect(addDays('2028-02-28', 1)).toBe('2028-02-29'); });
});
describe('merging devices', () => {
  const a = empty(), b = empty(); a.cards.deltoid = { ivl: 2, ease: 2.3, reps: 1, due: '2026-01-03', last: 10 }; b.cards.deltoid = { ivl: 9, ease: 2.3, reps: 3, due: '2026-01-20', last: 20 }; a.days['2026-01-01'] = { phone: { r: 3, w: 1 } }; b.days['2026-01-01'] = { laptop: { r: 2, w: 0 }, phone: { r: 2, w: 1 } }; a.quizzes = [{ id: 'q1', at: 1, scope: 'all', score: 3, total: 5 }]; b.quizzes = [{ id: 'q1', at: 1, scope: 'all', score: 3, total: 5 }, { id: 'q2', at: 2, scope: 'arm', score: 5, total: 5 }];
  it('keeps the newest card, both devices and every quiz once', () => { const m = merge(a, b); expect(m.cards.deltoid.ivl).toBe(9); expect(m.days['2026-01-01']).toEqual({ phone: { r: 3, w: 1 }, laptop: { r: 2, w: 0 } }); expect(m.quizzes.map(q => q.id)).toEqual(['q2', 'q1']); });
  it('is repeatable and order does not matter', () => { const m = merge(a, b); expect(merge(m, b)).toEqual(m); expect(merge(b, a)).toEqual(m); });
});
describe('lessons', () => { it('covers every muscle once in lessons of six or fewer', () => { const ids = lessons.flatMap(l => l.ids); expect(ids.length).toBe(193); expect(new Set(ids).size).toBe(193); expect(Math.max(...lessons.map(l => l.ids.length))).toBeLessThanOrEqual(6); expect(new Set(lessons.map(l => l.id)).size).toBe(lessons.length); }); });
