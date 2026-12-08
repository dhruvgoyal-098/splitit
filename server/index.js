const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const config = require('./config');
const db = require('./db');
const { seedIfEmpty } = require('./db/seed');

const authRoutes = require('./routes/auth');
const groupRoutes = require('./routes/groups');
const expenseRoutes = require('./routes/expenses');
const settlementRoutes = require('./routes/settlements');

function createApp() {
  const app = express();

  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, dbMode: db.getMode(), service: 'split-it' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/groups', groupRoutes);
  app.use('/api', expenseRoutes);
  app.use('/api', settlementRoutes);

  // Serve built React frontend in production / single-deploy mode
  const clientDistDir = path.resolve(__dirname, '../client/dist');
  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  // Global error handler
  app.use((err, req, res, next) => {
    console.error('[Error]', err);
    res.status(err.status || 500).json({
      error: err.message || 'Internal server error',
    });
  });

  return app;
}

async function start() {
  await db.initDb();
  if (config.seedDemo) {
    await seedIfEmpty();
  }
  const app = createApp();
  app.listen(config.port, '0.0.0.0', () => {
    console.log(`[Server] Split-It running on port ${config.port}`);
  });
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start Split-It server:', err);
    process.exit(1);
  });
}

module.exports = { createApp, start };
