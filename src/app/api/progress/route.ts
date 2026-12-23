import { auth } from '@/lib/auth';
import { progressSchema, readProgress, writeProgress } from '@/lib/progress-db';
/** Sends in what this device has and gets back everything the account has. */
export async function POST(req: Request) {
  const s = await auth.api.getSession({ headers: req.headers }); if (!s) return Response.json({ error: 'Sign in first' }, { status: 401 });
  if (Number(req.headers.get('content-length') ?? 0) > 1_000_000) return Response.json({ error: 'Too much data' }, { status: 413 });
  const p = progressSchema.safeParse(await req.json().catch(() => null)); if (!p.success) return Response.json({ error: 'That progress data is not valid' }, { status: 400 });
  try { await writeProgress(s.user.id, p.data); return Response.json(await readProgress(s.user.id)); } catch (e) { console.error('[progress]', e); return Response.json({ error: 'Could not save. Try again.' }, { status: 500 }); }
}
