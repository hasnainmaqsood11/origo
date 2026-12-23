import type { Metadata } from 'next'; import { Explorer } from '@/components/Explorer'; import { bone, muscle } from '@/lib/content';
export const metadata: Metadata = { title: 'Explore the body' };
export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string | string[] }> }) { const { m } = await searchParams; const id = typeof m === 'string' && (muscle(m) || bone(m)) ? m : null; return <Explorer initial={id} />; }
