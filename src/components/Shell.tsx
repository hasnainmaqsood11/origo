'use client';
import Link from 'next/link'; import { usePathname } from 'next/navigation'; import { useApp } from './providers'; import { SITE } from '@/lib/site';
const NAV = [['/explore', 'Body'], ['/learn', 'Lessons'], ['/quiz', 'Quiz'], ['/review', 'Review']] as const;
export function Header() {
  const { t, lang, setLang, user } = useApp(), path = usePathname();
  return <header className="head"><a className="skip" href="#main">Skip to content</a><Link href="/" className="mark">{SITE.name}</Link>
    <nav aria-label="Main">{NAV.map(([h, n]) => <Link key={h} href={h} aria-current={path.startsWith(h) ? 'page' : undefined}>{t(n)}</Link>)}</nav>
    <div className="head-end"><button className="lang" onClick={() => setLang(lang === 'en' ? 'ur' : 'en')} lang={lang === 'en' ? 'ur' : 'en'} aria-label={lang === 'en' ? 'Switch to Urdu' : 'Switch to English'}>{lang === 'en' ? 'اردو' : 'English'}</button><Link href={user ? '/account' : '/sign-in'} className="me">{user ? t('Account') : t('Sign in')}</Link></div></header>;
}
export function Footer() {
  return <footer className="foot"><p>{SITE.name} is for study. It is not medical advice.</p><p>3D body: Z-Anatomy, CC BY-SA 4.0, from BodyParts3D by The Database Center for Life Science. <Link href="/about">Full credits</Link></p><nav aria-label="Footer"><Link href="/muscles">All muscles</Link><Link href="/about">About</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav></footer>;
}
