'use client';
import Link from 'next/link'; import { useApp } from './providers'; import { group, layerName, movements, muscle, exercisesFor, type Muscle } from '@/lib/content';
export function say(s: string) { if (!('speechSynthesis' in window)) return; const u = new SpeechSynthesisUtterance(s); const vs = speechSynthesis.getVoices(); u.voice = vs.find(v => v.lang.startsWith('it')) ?? vs.find(v => v.lang.startsWith('en')) ?? null; u.lang = u.voice?.lang ?? 'en-GB'; u.rate = .8; speechSynthesis.cancel(); speechSynthesis.speak(u); }
export function Moves({ m }: { m: Muscle }) { const { lang } = useApp(); return <ul className="moves">{m.actions.map(a => <li key={a}>{movements[a].en[0].toUpperCase() + movements[a].en.slice(1)}{lang === 'ur' && <span className="ur" lang="ur" dir="rtl">{movements[a].ur}</span>}</li>)}</ul>; }
export function Facts({ m, onGo, short }: { m: Muscle; onGo?: (id: string) => void; short?: boolean }) {
  const { t, lang } = useApp(); const g = group(m.group);
  const go = (id: string) => { const x = muscle(id)!; return onGo ? <button key={id} className="ref" onClick={() => onGo(id)}>{x.name}</button> : <Link key={id} className="ref" href={`/muscles/${id}`}>{x.name}</Link>; };
  return <div className="facts"><p className="where">{lang === 'ur' ? <span lang="ur" dir="rtl">{g.ur}، {layerName.ur[m.layer - 1]} تہہ</span> : <>{g.en}, {layerName.en[m.layer - 1].toLowerCase()} layer</>}</p><p className="plain">{m.plain}</p>
    <h3>{t('What it does')}</h3><Moves m={m} />
    <dl><div className="f-o"><dt>{t('Origin')}</dt><dd>{m.origin}</dd></div><div className="f-i"><dt>{t('Insertion')}</dt><dd>{m.insertion}</dd></div><div><dt>{t('Nerve')}</dt><dd>{m.nerve}</dd></div>{!short && <div><dt>{t('Blood supply')}</dt><dd>{m.blood}</dd></div>}</dl>
    {m.note && <><h3>{t('In the clinic')}</h3><p>{m.note}</p></>}
    {!short && <>{m.partners.length > 0 && <><h3>{t('Works with')}</h3><p className="refs">{m.partners.map(go)}</p></>}{m.opposites.length > 0 && <><h3>{t('Works against')}</h3><p className="refs">{m.opposites.map(go)}</p></>}{exercisesFor(m).length > 0 && <><h3>{t('Exercises')}</h3><ul className="ex">{exercisesFor(m).map(x => <li key={x}>{x}</li>)}</ul></>}</>}</div>;
}
/** Muscle name whose letters widen at rest and narrow as it contracts. */
export function Name({ children, pulling, as: H = 'h2' }: { children: string; pulling?: boolean; as?: 'h1' | 'h2' }) { return <H className={'name' + (pulling ? ' is-pulling' : '')}>{children}</H>; }
