import fs from 'node:fs';
import { createApp } from './app.js';
import { env, isProd } from './config/env.js';
import { runMigrations } from './db/migrate.js';
import { seedInitialUsersOnce } from './db/seed-dev.js';

export function createConfiguredApp() {
  if (isProd && (env.jwtSecret === 'change-me' || env.jwtSecret.length < 32)) {
    throw new Error('Set a long random JWT_SECRET (32+ characters) in production');
  }
  if (!/^[0-9a-f]{64}$/i.test(env.trackingLinkKey)) {
    throw new Error('Set TRACKING_LINK_KEY to 64 hex characters (see .env.example)');
  }

  fs.mkdirSync(env.uploadDir, { recursive: true });
  return createApp();
}

export async function startServer() {
  const app = createConfiguredApp();

  if (process.env.AUTO_MIGRATE !== 'false') {
    await runMigrations();
    await seedInitialUsersOnce();
  }

  const port = Number(process.env.PORT || 5050);
  return app.listen(port, '0.0.0.0', () => {
    console.log(`Sugacoco API running on http://0.0.0.0:${port}`);
  });
}

const isMain = !!process.argv[1]?.replace(/\\/g, '/').match(/(?:dist|src)\/index\.(ts|js)$/);
if (isMain) {
  startServer().catch((error) => {
    console.error('Application startup failed:', error);
    process.exit(1);
  });
}
