'use client';
import { useEffect, useRef, useState } from 'react';
import type { BodyViewer, Label, Pick } from '@/viewer/BodyViewer';
import { muscle, bone } from '@/lib/content';
export type BodyState = 'loading' | 'ready' | 'none';
/** The 3D body. Calls onState('none') when the device cannot show it, so every screen can carry on without it. */
export function Body({ onReady, onState, onPick, names = true, interactive = true, label }: { onReady?: (v: BodyViewer) => void; onState?: (s: BodyState) => void; onPick?: (p: Pick) => void; names?: boolean; interactive?: boolean; label: string }) {
  const box = useRef<HTMLDivElement>(null), tip = useRef<HTMLDivElement>(null), lo = useRef<HTMLDivElement>(null), li = useRef<HTMLDivElement>(null), [state, setState] = useState<BodyState>('loading'), [pc, setPc] = useState(0), v = useRef<BodyViewer>(null); const cb = useRef({ onReady, onState, onPick, names }); cb.current = { onReady, onState, onPick, names };
  useEffect(() => {
    let dead = false; const to = (s: BodyState) => { if (!dead) { setState(s); cb.current.onState?.(s); } };
    void (async () => {
      try {
        const { BodyViewer } = await import('@/viewer/BodyViewer'); if (dead || !box.current) return;
        const place = (e: HTMLElement | null, l: Label) => { if (e) { e.style.opacity = l.show ? '1' : '0'; e.style.transform = `translate(${l.x}px,${l.y}px)`; } };
        const x = new BodyViewer(box.current, { interactive, onPick: p => cb.current.onPick?.(p), onProgress: f => !dead && setPc(Math.round(f * 100)), onLabels: ls => { place(lo.current, ls[0]); place(li.current, ls[1]); },
          onHover: (p, cx, cy) => { const e = tip.current; if (!e) return; if (!p || !cb.current.names) { e.style.opacity = '0'; return; } const b = box.current!.getBoundingClientRect(); e.textContent = (p.kind === 'muscle' ? muscle(p.id) : bone(p.id))?.name ?? ''; e.style.opacity = '1'; e.style.transform = `translate(${Math.min(cx - b.left + 14, b.width - e.offsetWidth - 8)}px,${cy - b.top + 16}px)`; } });
        v.current = x; await x.load(); if (dead) return; to('ready'); cb.current.onReady?.(x);
      } catch (e) { console.warn('3D body unavailable:', e); v.current?.dispose(); v.current = null; to('none'); }
    })();
    return () => { dead = true; v.current?.dispose(); v.current = null; };
  }, [interactive]);
  const keys = (e: React.KeyboardEvent) => { const x = v.current; if (!x || !interactive || e.target !== e.currentTarget) return; const m: Record<string, () => void> = { ArrowLeft: () => x.orbit(-.15, 0), ArrowRight: () => x.orbit(.15, 0), ArrowUp: () => x.orbit(0, -.1), ArrowDown: () => x.orbit(0, .1), '+': () => x.zoom(.88), '=': () => x.zoom(.88), '-': () => x.zoom(1.14) }; if (m[e.key]) { e.preventDefault(); m[e.key](); } };
  return <div className={`body body-${state}`} tabIndex={interactive ? 0 : -1} role={interactive ? 'application' : 'img'} aria-label={label} onKeyDown={keys}>
    <div ref={box} className="body-canvas" />
    <div ref={tip} className="tip" aria-hidden /><div ref={lo} className="at at-o" aria-hidden><span>Origin</span></div><div ref={li} className="at at-i" aria-hidden><span>Insertion</span></div>
    {state === 'loading' && <div className="body-wait" role="status"><img src="/poster.webp" alt="" /><p>Bringing in the body, {pc}%</p><i style={{ transform: `scaleX(${pc / 100})` }} /></div>}
    {state === 'none' && <div className="body-none"><img src="/poster.webp" alt="Front view of the muscles of the body" /><p>This device can't show the 3D body. Lessons, quizzes and every muscle page still work.</p></div>}
  </div>;
}
