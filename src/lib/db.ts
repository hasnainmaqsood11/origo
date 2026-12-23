import { Pool } from 'pg';
const g = globalThis as { origoPool?: Pool };
/** One small pool per server instance. Use Neon's pooled connection string. */
export const db = (g.origoPool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 }));
