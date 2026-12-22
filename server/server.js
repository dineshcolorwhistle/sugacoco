// Start file for hosting panels (Hostinger / Webuzo: "server/server.js").
// Avoids top-level await so launchers that load via require() can start it cleanly.
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(dirname(fileURLToPath(import.meta.url)));

(async () => {
  try {
    const { startServer } = await import('./dist/index.js');
    await startServer();
  } catch (error) {
    console.error('Application startup failed:', error);
    process.exit(1);
  }
})();
