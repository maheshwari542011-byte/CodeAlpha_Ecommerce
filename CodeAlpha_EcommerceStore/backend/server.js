const env = require('./src/config/env');
const { initSchema } = require('./src/db/schema');
const { seedDatabaseIfEmpty } = require('./src/db/seed');
const { createApp } = require('./src/app');

async function startServer() {
  initSchema();

  if (env.autoSeed) {
    await seedDatabaseIfEmpty();
  }

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`\nNovaCart E-Commerce Store running at http://localhost:${env.port}`);
    console.log(`API Health: http://localhost:${env.port}/api/health`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
