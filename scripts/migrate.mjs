// Applies db/*.sql in order. Safe to run again. Usage: DATABASE_URL=... npm run db:migrate
import fs from 'node:fs'; import pg from 'pg';
const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); const dir = new URL('../db/', import.meta.url);
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) { await c.query(fs.readFileSync(new URL(f, dir), 'utf8')); console.log('applied', f); }
await c.end();
