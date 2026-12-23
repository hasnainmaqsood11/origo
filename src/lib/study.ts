import { muscles, muscle, movements, group, groups, inGroup, type Muscle, type Region } from './content';

// ---------- progress ----------
export type Card = { ivl: number; ease: number; reps: number; due: string; last: number };
export type Quiz = { id: string; at: number; scope: string; score: number; total: number };
export type Progress = { cards: Record<string, Card>; days: Record<string, Record<string, { r: number; w: number }>>; quizzes: Quiz[]; lessons: Record<string, number> };
export const empty = (): Progress => ({ cards: {}, days: {}, quizzes: [], lessons: {} });
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (k: string, n: number) => { const [y, m, d] = k.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)); };

export type Grade = 'again' | 'hard' | 'good' | 'easy';
/** SM-2 style spacing: forgetting resets to tomorrow and lowers the ease; remembering stretches the gap. */
export function grade(c: Card | undefined, g: Grade, today: string, now = Date.now()): Card {
  const e0 = c?.ease ?? 2.3, prev = c?.ivl ?? 0, ease = Math.min(3, Math.max(1.3, e0 + { again: -.2, hard: -.1, good: 0, easy: .15 }[g]));
  const ivl = g === 'again' ? 1 : prev < 1 ? { hard: 1, good: 2, easy: 4 }[g] : Math.min(365, Math.max(prev + 1, Math.round(prev * (g === 'hard' ? 1.2 : g === 'good' ? ease : ease * 1.3))));
  return { ivl, ease: +ease.toFixed(2), reps: g === 'again' ? 0 : (c?.reps ?? 0) + 1, due: addDays(today, ivl), last: now };
}
export const dueCards = (p: Progress, today: string) => Object.entries(p.cards).filter(([id, c]) => c.due <= today && muscle(id)).sort((a, b) => a[1].due.localeCompare(b[1].due) || a[1].ivl - b[1].ivl).map(([id]) => id);
export const isKnown = (c?: Card) => !!c && c.ivl >= 7;
export function streak(p: Progress, today: string) { const on = (k: string) => Object.values(p.days[k] ?? {}).some(x => x.r + x.w > 0); let k = on(today) ? today : addDays(today, -1), n = 0; while (on(k)) { n++; k = addDays(k, -1); } return n; }
export const answered = (p: Progress, day: string) => Object.values(p.days[day] ?? {}).reduce((s, x) => s + x.r + x.w, 0);

/** Safe to repeat: merging the same data twice changes nothing. */
export function merge(a: Progress, b: Progress): Progress {
  const cards = { ...a.cards }; for (const [k, c] of Object.entries(b.cards)) if (!cards[k] || c.last > cards[k].last) cards[k] = c;
  const days: Progress['days'] = structuredClone(a.days); for (const [d, dev] of Object.entries(b.days)) for (const [k, v] of Object.entries(dev)) { const x = ((days[d] ??= {})[k] ??= { r: 0, w: 0 }); x.r = Math.max(x.r, v.r); x.w = Math.max(x.w, v.w); }
  const q = new Map([...a.quizzes, ...b.quizzes].map(x => [x.id, x])); const lessons = { ...a.lessons }; for (const [k, t] of Object.entries(b.lessons)) lessons[k] = Math.max(lessons[k] ?? 0, t);
  return { cards, days, quizzes: [...q.values()].sort((x, y) => y.at - x.at).slice(0, 200), lessons };
}

// ---------- lessons ----------
export type Lesson = { id: string; group: string; part: number; parts: number; ids: string[] };
export const lessons: Lesson[] = groups.flatMap(g => { const all = inGroup(g.id), n = Math.ceil(all.length / 6), size = Math.ceil(all.length / n); return Array.from({ length: n }, (_, i) => ({ id: n > 1 ? `${g.id}-${i + 1}` : g.id, group: g.id, part: i + 1, parts: n, ids: all.slice(i * size, (i + 1) * size).map(m => m.id) })); });
export const lesson = (id: string) => lessons.find(l => l.id === id);

// ---------- questions ----------
export type Kind = 'see' | 'action' | 'nerve' | 'origin' | 'insertion';
export type Question = { kind: Kind; id: string; options: string[]; answer: number };
export type Rng = () => number;
export const seeded = (s: number): Rng => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const shuffle = <X,>(a: X[], r: Rng) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const bare = (s: string) => s.replace(/\s*\([^)]*\)/g, '');
const words = (s: string) => new Set(bare(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !/^(nerve|nerves|branch|branches|anterior|posterior|upper|lower|surface|front|back|side|base|body|deep|medial|lateral|bone|process|muscle)$/.test(w)));
/** Two answers clash when they name the same structure, so both could be defended as correct. */
export const clash = (a: string, b: string) => { const x = words(a), y = words(b); let n = 0; for (const w of x) if (y.has(w)) n++; return bare(a) === bare(b) || n > 0 && n >= Math.min(x.size, y.size) * .5 || !x.size || !y.size; };
export function ask(m: Muscle, kind: Kind, r: Rng): Question | null {
  const near = shuffle(muscles.filter(x => x.id !== m.id), r).sort((a, b) => rank(a, m) - rank(b, m)); let right: string, pool: string[];
  if (kind === 'see') { right = m.name; pool = near.map(x => x.name); }
  else if (kind === 'action') { right = m.actions[0]; const pre = right.split('-')[0]; const all = shuffle(Object.keys(movements), r); pool = [...all.filter(a => a.startsWith(pre + '-')), ...near.map(x => x.actions[0]), ...all].filter(a => !m.actions.includes(a)); }
  else { right = m[kind]; pool = near.map(x => x[kind]); }
  const opts = [right]; for (const p of pool) { if (opts.length === 4) break; if (opts.includes(p) || (kind !== 'see' && kind !== 'action' && opts.some(o => clash(o, p)))) continue; opts.push(p); }
  if (opts.length < 4) return null; const options = shuffle(opts, r); return { kind, id: m.id, options, answer: options.indexOf(right) };
}
const rank = (x: Muscle, m: Muscle) => x.group === m.group ? 0 : group(x.group).region === group(m.group).region ? 1 : 2;
export function buildQuiz(o: { scope: string; count: number; with3d: boolean; level?: 'easy' | 'all' }, r: Rng = Math.random): Question[] {
  const pool = muscles.filter(m => (o.scope === 'all' || group(m.group).region === o.scope as Region || m.group === o.scope) && (o.level !== 'easy' || m.layer < 3));
  const kinds: Kind[] = o.with3d ? ['see', 'action', 'see', 'nerve', 'origin', 'insertion'] : ['action', 'nerve', 'origin', 'insertion'];
  const out: Question[] = [], ms = shuffle(pool.length ? pool : muscles.filter(m => o.scope === 'all' || group(m.group).region === o.scope || m.group === o.scope), r); const seen = new Set<string>();
  for (let i = 0; out.length < o.count && i < o.count * 12; i++) { const m = ms[i % ms.length], k = kinds[(i + Math.floor(i / ms.length)) % kinds.length], key = m.id + k; if (seen.has(key)) continue; seen.add(key); const q = ask(m, k, r); if (q) out.push(q); }
  return out;
}
