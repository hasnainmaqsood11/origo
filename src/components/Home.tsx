'use client';
import Link from 'next/link'; import { useEffect, useRef, useState } from 'react'; import { Body, type BodyState } from './Body'; import { useApp } from './providers'; import { TryOne } from './Study'; import type { BodyViewer } from '@/viewer/BodyViewer'; import { groups, inGroup, regions } from '@/lib/content';
const L = (a: number, b: number, t: number) => a + (b - a) * t, S = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function Home() {
  const { t, lang } = useApp(); const track = useRef<HTMLDivElement>(null), v = useRef<BodyViewer>(null), word = useRef<HTMLSpanElement>(null), [state, setState] = useState<BodyState>('loading'), [step, setStep] = useState(0);
  useEffect(() => {
    if (state !== 'ready') return; const x = v.current!; let raf = 0, sel = false, alive = true;
    const draw = () => { raf = 0; if (!alive || !track.current) return; const b = track.current.getBoundingClientRect(), f = Math.min(1, Math.max(0, -b.top / Math.max(1, b.height - innerHeight))), nar = innerWidth < 800, D = x.fullDist();
      const peel = 3 * S(.14, .56, f) * (1 - S(.64, .78, f)), close = S(.7, .9, f), yaw = L(-.35, 2 * Math.PI - .35, S(.08, .66, f)) - .55 * close;
      x.setPeel(peel, true); x.pose({ yaw, pitch: L(.04, .06, close), dist: L(D * (nar ? 1.34 : 1.02), nar ? 1.25 : 1.05, close), target: [L(0, -.17, close), L(nar ? .86 : .88, 1.2, close), -.02], shift: nar ? 0 : .42, lift: nar ? L(-.36, -.3, close) : 0 });
      const on = close > .55; if (on !== sel) { sel = on; x.select(on ? 'biceps-brachii' : null, { glide: false }); x.setPulling(on); } setStep(f < .1 ? 0 : f < .34 ? 1 : f < .68 ? 2 : 3); };
    const go = () => { raf ||= requestAnimationFrame(draw); }; draw(); addEventListener('scroll', go, { passive: true }); addEventListener('resize', go); return () => { alive = false; cancelAnimationFrame(raf); removeEventListener('scroll', go); removeEventListener('resize', go); };
  }, [state]);
  const cls = (i: number) => 'act' + (step === i ? ' on' : '');
  return <main id="main" className="home"><div className={'track' + (state === 'none' ? ' flat' : '')} ref={track}><div className="hold"><Body interactive={false} label="A 3D body whose muscles peel away to the skeleton as you scroll" onReady={x => { v.current = x; }} onState={setState} />
    <section className={cls(0) + ' act-hero'}><h1>Learn the body by taking it apart</h1><p>193 muscles on a real 3D body, for medical and physiotherapy students. Free, in English and Urdu.</p><div className="tools"><Link className="btn ink" href="/explore">{t('Open the body')}</Link><Link className="btn" href="/quiz">{t('Take a quiz')}</Link></div></section>
    <section className={cls(1)}><h2>Lift off the surface</h2><p>Slide from the outer muscles to the ones underneath. Turn the body, spread it apart, or hide what is in your way.</p></section>
    <section className={cls(2)}><h2>Go down to the bone</h2><p>Each muscle starts on one bone and pulls on another. Pick a muscle and both areas light up, right where they are on the skeleton.</p></section>
    <section className={cls(3)}><h2><span ref={word} className={'stretch' + (step === 3 ? ' on' : '')}>Biceps brachii</span></h2><p>Watch it shorten. It starts at the <span className="k-o">shoulder blade</span>, pulls on the <span className="k-i">radius</span>, bends the elbow and turns the palm up.</p><div className="tools"><Link className="btn ink" href="/explore?m=biceps-brachii">Open biceps brachii</Link></div></section></div></div>
    <section className="band"><div><h2>Then make it stay</h2><p>Answer a question. Whatever you miss comes back in tomorrow's review, and whatever you know comes back later and later.</p><p><Link href="/review">See how review works</Link></p></div><TryOne /></section>
    <section className="index"><h2>Start anywhere</h2><div>{regions.map(r => <div key={r.id}><h3>{lang === 'ur' ? r.ur : r.en}</h3><ul>{groups.filter(g => g.region === r.id).map(g => <li key={g.id}><Link href={`/learn/${inGroup(g.id).length > 6 ? g.id + '-1' : g.id}`}>{lang === 'ur' ? g.ur : g.en}</Link><small>{inGroup(g.id).length}</small></li>)}</ul></div>)}</div></section></main>;
}
