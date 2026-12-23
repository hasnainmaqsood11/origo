import raw from '../content.generated.json';
export type Muscle = { id: string; name: string; group: string; layer: 1 | 2 | 3; origin: string; insertion: string; nerve: string; blood: string; actions: string[]; plain: string; note: string | null; c: number[]; s: number[]; o: boolean; i: boolean; partners: string[]; opposites: string[] };
export type Bone = { id: string; name: string; c: number[]; s: number[] };
export type Group = { id: string; en: string; ur: string; region: Region };
export type Region = 'head' | 'neck' | 'trunk' | 'arm' | 'leg';
export type Movement = { en: string; ur: string; opp: string | null; ex: string | null };
export const muscles = raw.muscles as unknown as Muscle[];
export const bones = raw.bones as Bone[];
export const groups = raw.groups as Group[];
export const movements = raw.movements as Record<string, Movement>;
const mById = new Map(muscles.map(m => [m.id, m])), bById = new Map(bones.map(b => [b.id, b])), gById = new Map(groups.map(g => [g.id, g]));
export const muscle = (id: string) => mById.get(id);
export const bone = (id: string) => bById.get(id);
export const group = (id: string) => gById.get(id)!;
export const inGroup = (id: string) => muscles.filter(m => m.group === id);
export const regions: { id: Region; en: string; ur: string }[] = [
  { id: 'head', en: 'Head', ur: 'سر' }, { id: 'neck', en: 'Neck', ur: 'گردن' }, { id: 'trunk', en: 'Trunk', ur: 'دھڑ' }, { id: 'arm', en: 'Arm', ur: 'بازو اور ہاتھ' }, { id: 'leg', en: 'Leg', ur: 'ٹانگ' },
];
export const layerName = { en: ['Surface', 'Middle', 'Deep'], ur: ['بیرونی', 'درمیانی', 'گہری'] };
export const exercisesFor = (m: Muscle) => [...new Set(m.actions.map(a => movements[a].ex).filter((x): x is string => !!x))];
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9؀-ۿ ]/g, ' ').replace(/\s+/g, ' ').trim();
/** Search by name, movement (English or Urdu), nerve or group. Best matches first. */
export function searchMuscles(q: string, limit = 40): Muscle[] {
  const words = norm(q).split(' ').filter(Boolean); if (!words.length) return [];
  return muscles.map(m => {
    const name = norm(m.name), g = group(m.group), rest = norm([g.en, g.ur, m.nerve, m.plain, ...m.actions.flatMap(a => [movements[a].en, movements[a].ur])].join(' '));
    let s = 0; for (const w of words) { const hit = name.startsWith(w) ? 6 : name.split(' ').some(x => x.startsWith(w)) ? 4 : name.includes(w) ? 2 : rest.includes(w) ? 1 : 0; if (!hit) return { m, s: 0 }; s += hit; }
    return { m, s };
  }).filter(x => x.s).sort((a, b) => b.s - a.s || a.m.name.length - b.m.name.length).slice(0, limit).map(x => x.m);
}
