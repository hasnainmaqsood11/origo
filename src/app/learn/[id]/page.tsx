import type { Metadata } from 'next'; import { notFound } from 'next/navigation'; import { LessonApp } from '@/components/Study'; import { lesson, lessons } from '@/lib/study'; import { group } from '@/lib/content';
type P = { params: Promise<{ id: string }> }; export const dynamicParams = false; export const generateStaticParams = () => lessons.map(l => ({ id: l.id }));
export async function generateMetadata({ params }: P): Promise<Metadata> { const l = lesson((await params).id); return { title: l ? `${group(l.group).en} lesson${l.parts > 1 ? ` ${l.part}` : ''}` : 'Lesson' }; }
export default async function Page({ params }: P) { const l = lesson((await params).id); if (!l) notFound(); return <LessonApp key={l.id} lesson={l} />; }
