import { z } from 'zod';
import { db } from './db';
import type { Progress } from './study';
const day = z.iso.date(), ms = z.number().int().min(0).max(4e12), n = z.number().int().min(0).max(100000);
export const progressSchema = z.object({
  cards: z.record(z.string().max(60), z.object({ ivl: z.number().int().min(0).max(365), ease: z.number().min(1).max(4), reps: n, due: day, last: ms })).refine(o => Object.keys(o).length <= 400),
  days: z.record(day, z.record(z.string().max(40), z.object({ r: n, w: n }))).refine(o => Object.keys(o).length <= 1500),
  quizzes: z.array(z.object({ id: z.uuid(), at: ms, scope: z.string().max(40), score: n, total: n.min(1) }).refine(q => q.score <= q.total)).max(200),
  lessons: z.record(z.string().max(60), ms).refine(o => Object.keys(o).length <= 200),
});
export async function readProgress(user: string): Promise<Progress> {
  const [c, d, q, l] = await Promise.all([
    db.query(`select muscle, ivl, ease, reps, due::text, last::float8 as last from review_card where "userId"=$1`, [user]), db.query(`select day::text, device, r, w from study_day where "userId"=$1`, [user]),
    db.query(`select id, at::float8 as at, scope, score, total from quiz_result where "userId"=$1 order by at desc limit 200`, [user]), db.query(`select lesson, at::float8 as at from lesson_done where "userId"=$1`, [user])]);
  const days: Progress['days'] = {}; for (const x of d.rows) (days[x.day] ??= {})[x.device] = { r: x.r, w: x.w };
  return { cards: Object.fromEntries(c.rows.map(({ muscle, ...x }) => [muscle, x])), days, quizzes: q.rows, lessons: Object.fromEntries(l.rows.map(x => [x.lesson, x.at])) };
}
/** Same rules as merge() in study.ts, done by the database so two devices cannot overwrite each other. */
export async function writeProgress(user: string, p: Progress) {
  const c = await db.connect(); const J = JSON.stringify;
  try {
    await c.query('begin');
    await c.query(`insert into review_card select $1, muscle, ivl, ease, reps, due, last from jsonb_to_recordset($2::jsonb) as x(muscle text, ivl int, ease real, reps int, due date, last bigint) on conflict ("userId", muscle) do update set ivl=excluded.ivl, ease=excluded.ease, reps=excluded.reps, due=excluded.due, last=excluded.last where excluded.last > review_card.last`, [user, J(Object.entries(p.cards).map(([muscle, x]) => ({ muscle, ...x })))]);
    await c.query(`insert into study_day select $1, day, device, r, w from jsonb_to_recordset($2::jsonb) as x(day date, device text, r int, w int) on conflict ("userId", day, device) do update set r=greatest(study_day.r, excluded.r), w=greatest(study_day.w, excluded.w)`, [user, J(Object.entries(p.days).flatMap(([day, d]) => Object.entries(d).map(([device, x]) => ({ day, device, ...x }))))]);
    await c.query(`insert into quiz_result select $1, id, at, scope, score, total from jsonb_to_recordset($2::jsonb) as x(id uuid, at bigint, scope text, score int, total int) on conflict do nothing`, [user, J(p.quizzes)]);
    await c.query(`insert into lesson_done select $1, lesson, at from jsonb_to_recordset($2::jsonb) as x(lesson text, at bigint) on conflict ("userId", lesson) do update set at=greatest(lesson_done.at, excluded.at)`, [user, J(Object.entries(p.lessons).map(([lesson, at]) => ({ lesson, at })))]);
    await c.query('commit');
  } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } finally { c.release(); }
}
