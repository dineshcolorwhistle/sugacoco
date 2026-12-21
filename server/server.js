// Start file for hosting panels (Hostinger / Webuzo: "server/server.js").
// Avoids top-level await so launchers that load via require() can start it cleanly.
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(dirname(fileURLToPath(import.meta.url)));

(async () => {
  try {
    const { createConfiguredApp } = await import('./dist/index.js');
    const app = createConfiguredApp();
    const port = Number(process.env.PORT || 5050);

    app.listen(port, '0.0.0.0', () => {
      console.log(`Sugacoco API running on http://0.0.0.0:${port}`);
    });
  } catch (error) {
    console.error('Application startup failed:', error);
    process.exit(1);
  }
})();
