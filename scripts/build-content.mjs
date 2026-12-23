// data/*.txt + data/manifest.json -> src/content.generated.json (validated)
import fs from 'node:fs';
const rows = f => fs.readFileSync(new URL('../data/' + f, import.meta.url), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => l.split('|').map(s => s.trim()));
const man = JSON.parse(fs.readFileSync(new URL('../data/manifest.json', import.meta.url), 'utf8'));
const NAMES = { 'lumbrical-of-hand': 'Lumbricals of the hand', 'lumbrical-of-foot': 'Lumbricals of the foot', 'external-intercostal': 'External intercostals', 'internal-intercostal': 'Internal intercostals', 'innermost-intercostal': 'Innermost intercostals', 'external-abdominal-oblique': 'External oblique', 'internal-abdominal-oblique': 'Internal oblique', 'splenius-colli': 'Splenius cervicis', 'rectus-posterior-major-capitis': 'Rectus capitis posterior major', 'rectus-posterior-minor-capitis': 'Rectus capitis posterior minor', 'rectus-anterior-capitis': 'Rectus capitis anterior', 'rectus-lateralis-capitis': 'Rectus capitis lateralis', 'obliquus-superior-capitis': 'Obliquus capitis superior', 'obliquus-inferior-capitis': 'Obliquus capitis inferior', 'pubo-analis': 'Puboanalis', 'thyro-arytenoid': 'Thyroarytenoid', 'lateral-crico-arytenoid': 'Lateral cricoarytenoid', 'posterior-crico-arytenoid': 'Posterior cricoarytenoid', 'scalenus-anterior': 'Scalenus anterior', 'superior-gemellus': 'Gemellus superior', 'inferior-gemellus': 'Gemellus inferior', 'lateral-intertransversarii-lumborum': 'Lateral lumbar intertransversarii', 'levatores-costarum': 'Levatores costarum' };
const nice = id => NAMES[id] ?? (id[0].toUpperCase() + id.slice(1).replaceAll('-', ' ').replace(/ of (hand|foot)$/, ' of the $1'));
const groups = rows('groups.txt').map(([id, en, ur, region]) => ({ id, en, ur, region }));
const movements = Object.fromEntries(rows('movements.txt').map(([id, en, ur, opp, ex]) => [id, { en, ur, opp: opp || null, ex: ex || null }]));
const fail = m => { throw new Error('content: ' + m); };
for (const [id, m] of Object.entries(movements)) if (m.opp && !movements[m.opp]) fail(`${id} opposite ${m.opp}`);
const muscles = rows('muscles.txt').map(r => {
  if (r.length !== 10) fail('bad row ' + r[0]);
  const [id, group, layer, origin, insertion, nerve, blood, acts, plain, note] = r;
  if (!groups.some(g => g.id === group)) fail(`${id} group ${group}`);
  if (!man.muscles[id]) fail(`${id} has no 3D mesh`);
  const actions = acts.split(','); for (const a of actions) if (!movements[a]) fail(`${id} movement ${a}`);
  return { id, name: nice(id), group, layer: +layer, origin, insertion, nerve, blood, actions, plain, note: note || null, ...man.muscles[id] };
});
const region = Object.fromEntries(groups.map(g => [g.id, g.region]));
const score = (m, x, set) => x.actions.reduce((s, a, i) => s + (set.includes(a) ? 3 - Math.min(i, 2) : 0), 0) + (region[x.group] === region[m.group] ? .5 : 0);
for (const m of muscles) {
  const main = m.actions.slice(0, 2), opp = main.map(a => movements[a].opp).filter(Boolean);
  const pick = set => set.length ? muscles.filter(x => x !== m && x.actions.some(a => set.includes(a))).sort((a, b) => score(m, b, set) - score(m, a, set) || a.id.localeCompare(b.id)).slice(0, 4).map(x => x.id) : [];
  m.partners = pick(main.slice(0, 1)); m.opposites = pick(opp.slice(0, 1)).filter(x => !m.partners.includes(x));
}
const bones = Object.entries(man.bones).map(([id, b]) => ({ id, name: nice(id).replace(/ of the (hand|foot)$/, ' of the $1'), ...b }));
fs.writeFileSync(new URL('../src/content.generated.json', import.meta.url), JSON.stringify({ groups, movements, muscles, bones }));
console.log(`content: ${muscles.length} muscles, ${bones.length} bones, ${groups.length} groups`);
