import type { Metadata } from 'next'; import { QuizApp } from '@/components/Study'; import { groups, regions } from '@/lib/content';
export const metadata: Metadata = { title: 'Quiz' };
export default async function Page({ searchParams }: { searchParams: Promise<{ part?: string | string[] }> }) { const { part } = await searchParams; return <QuizApp scope0={[...groups, ...regions].some(g => g.id === part) ? String(part) : 'all'} />; }
