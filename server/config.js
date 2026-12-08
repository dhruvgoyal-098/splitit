require('dotenv').config();

module.exports = {
  port: Number(process.env.PORT) || 5000,
  databaseUrl: (process.env.DATABASE_URL || '').trim(),
  pgSsl: process.env.PG_SSL === 'true',
  seedDemo: process.env.SEED_DEMO !== 'false',
  jwtSecret: process.env.JWT_SECRET || 'split-it-dev-secret-change-in-production',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  pgliteDir: process.env.PGLITE_DIR || './data/pglite',
};
