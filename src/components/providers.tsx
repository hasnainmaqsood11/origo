'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { authClient } from '@/lib/auth-client';
import { UR, type Lang } from '@/lib/i18n';
import { addDays, dayKey, empty, grade, merge, type Grade, type Progress, type Quiz } from '@/lib/study';

const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode: progress lasts for this visit */ } }, del: (k: string) => { try { localStorage.removeItem(k); } catch { /* ignore */ } } };
type Ctx = {
  lang: Lang; setLang: (l: Lang) => void; t: (s: string) => string;
  p: Progress; loaded: boolean; user: { id: string; name: string; email: string } | null; userPending: boolean; sync: 'idle' | 'saving' | 'error'; retrySync: () => void;
  mark: (id: string, g: Grade) => void; add: (ids: string[]) => void; drop: (id: string) => void; tally: (ok: boolean) => void; saveQuiz: (q: Omit<Quiz, 'id' | 'at'>) => void; finishLesson: (id: string) => void; clearLocal: () => void;
};
const C = createContext<Ctx>(null!);
export const useApp = () => useContext(C);
const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));

export function Providers({ children }: { children: ReactNode }) {
  const [lang, setL] = useState<Lang>('en'), [p, setP] = useState<Progress>(empty), [loaded, setLoaded] = useState(false), [sync, setSync] = useState<Ctx['sync']>('idle'); const pr = useRef(p), device = useRef('');
  const { data, isPending } = authClient.useSession(); const user = data?.user ?? null, uid = user?.id;
  useEffect(() => { if (store.get('origo:lang') === 'ur') setL('ur'); let d = store.get('origo:device'); if (!d) { d = uuid().slice(0, 12); store.set('origo:device', d); } device.current = d; try { const s = JSON.parse(store.get('origo:progress') ?? 'null'); if (s?.cards) { pr.current = { ...empty(), ...s }; setP(pr.current); } } catch { /* damaged copy: start clean */ } setLoaded(true); }, []);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dataset.lang = lang; }, [lang]);
  const put = useCallback((n: Progress) => { pr.current = n; setP(n); store.set('origo:progress', JSON.stringify(n)); }, []);
  const push = useCallback(async () => { setSync('saving'); try { const r = await fetch('/api/progress', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(pr.current) }); if (!r.ok) throw 0; put(merge(pr.current, await r.json())); setSync('idle'); } catch { setSync('error'); } }, [put]);
  // progress on this device belongs to whoever signed in last; never mix two accounts
  useEffect(() => { if (!loaded || !uid) return; const owner = store.get('origo:owner'); if (owner && owner !== uid) put(empty()); store.set('origo:owner', uid); void push(); }, [uid, loaded, push, put]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined); const change = useCallback((f: (x: Progress) => Progress) => { put(f(pr.current)); if (uid) { clearTimeout(timer.current); timer.current = setTimeout(() => void push(), 1500); } }, [put, push, uid]);
  const v = useMemo<Ctx>(() => ({
    lang, setLang: l => { setL(l); store.set('origo:lang', l); }, t: s => lang === 'ur' ? UR[s] ?? s : s, p, loaded, user, userPending: isPending, sync, retrySync: () => void push(),
    mark: (id, g) => change(x => ({ ...x, cards: { ...x.cards, [id]: grade(x.cards[id], g, dayKey()) } })),
    add: ids => change(x => { const cards = { ...x.cards }; for (const id of ids) if (!cards[id] || cards[id].due > '9000') cards[id] = { ivl: 0, ease: 2.3, reps: 0, due: dayKey(), last: Date.now() }; return { ...x, cards }; }),
    drop: id => change(x => ({ ...x, cards: { ...x.cards, [id]: { ...x.cards[id], ivl: 0, due: '9999-01-01', last: Date.now() } } })),
    tally: ok => change(x => { const k = dayKey(), d = x.days[k]?.[device.current] ?? { r: 0, w: 0 }; return { ...x, days: { ...x.days, [k]: { ...x.days[k], [device.current]: ok ? { ...d, r: d.r + 1 } : { ...d, w: d.w + 1 } } } }; }),
    saveQuiz: q => change(x => ({ ...x, quizzes: [{ ...q, id: uuid(), at: Date.now() }, ...x.quizzes].slice(0, 200) })), finishLesson: id => change(x => ({ ...x, lessons: { ...x.lessons, [id]: Date.now() } })),
    clearLocal: () => { clearTimeout(timer.current); store.del('origo:owner'); put(empty()); },
  }), [lang, p, loaded, user, isPending, sync, change, push, put]);
  return <C.Provider value={v}>{children}</C.Provider>;
}
export { addDays };
