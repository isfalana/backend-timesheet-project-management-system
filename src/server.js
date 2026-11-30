const env = require('./config/env');
const { sequelize } = require('./models');
const app = require('./app');

let server;

const startServer = async () => {
  try {
    await sequelize.authenticate();
    console.log(`[DB] Terhubung ke PostgreSQL (${env.activeDbName} @ ${env.DB_HOST}:${env.DB_PORT})`);

    server = app.listen(env.PORT, () => {
      console.log(`[Server] Timesheet Backend API berjalan di http://localhost:${env.PORT}${env.API_PREFIX}`);
    });
  } catch (err) {
    console.error('[Startup Error] Gagal menjalankan server:', err);
    process.exit(1);
  }
};

const shutdown = async (signal) => {
  console.log(`[Server] Menerima sinyal ${signal}, menutup koneksi...`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await sequelize.close();
  process.exit(0);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

startServer();
