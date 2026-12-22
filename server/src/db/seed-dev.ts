/** Dev only: one test login per role. Password for all: Sugacoco@123 */
import type { Connection, RowDataPacket } from 'mysql2/promise';
import { isProd } from '../config/env.js';
import { pool } from './pool.js';
import { upsertUser } from './create-user.js';
import { withAdvisoryLock } from './migrate.js';

const PASSWORD = 'Sugacoco@123';
const INITIAL_SEED_MARKER = 'seed-dev:initial';
const users = [
  ['Sales User', 'sales@sugacoco.test', 'SALES'],
  ['Accounts User', 'accounts@sugacoco.test', 'ACCOUNTS'],
  // QC and Packaging are one role since 2026-12-11. The second login is kept for the tests.
  ['QC / Packaging User', 'qc@sugacoco.test', 'QC'],
  ['QC / Packaging User 2', 'packaging@sugacoco.test', 'QC'],
  ['Documentation User', 'docs@sugacoco.test', 'DOCUMENTATION'],
  ['MD Admin', 'admin@sugacoco.test', 'ADMIN'],
] as const;

export async function seedUsers(log = true, db: Pick<Connection, 'query'> = pool) {
  for (const [name, email, role] of users) {
    await upsertUser(name, email, role, PASSWORD, db);
    if (log) console.log(`${role.padEnd(14)} ${email}`);
  }
  if (log) console.log(`Password for all: ${PASSWORD}`);
}

/**
 * Run the initial user seed strictly once when the database has no users yet.
 * Records a marker in schema_migrations so future deployments never re-run it.
 */
export async function seedInitialUsersOnce(): Promise<boolean> {
  const conn = await pool.getConnection();
  try {
    return await withAdvisoryLock(conn, async () => {
      const [marker] = await conn.query<RowDataPacket[]>(
        'SELECT 1 FROM schema_migrations WHERE name = ? LIMIT 1',
        [INITIAL_SEED_MARKER],
      );
      if (marker.length > 0) return false;

      const [[row]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS count FROM users');
      if (Number(row?.count) > 0) {
        await conn.query('INSERT IGNORE INTO schema_migrations (name) VALUES (?)', [
          INITIAL_SEED_MARKER,
        ]);
        return false;
      }

      console.log('Running one-time initial user seed ...');
      await seedUsers(false, conn);
      await conn.query('INSERT IGNORE INTO schema_migrations (name) VALUES (?)', [
        INITIAL_SEED_MARKER,
      ]);
      console.log('Initial user seed complete (will not run again on future deployments).');
      return true;
    });
  } finally {
    conn.release();
  }
}

async function main() {
  if (isProd) throw new Error('seed-dev must not run in production');
  await seedUsers(true);
}

const isMain = !!process.argv[1]?.replace(/\\/g, '/').match(/seed-dev\.(ts|js)$/);
if (isMain) {
  main()
    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
