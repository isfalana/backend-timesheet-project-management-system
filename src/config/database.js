const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(process.cwd(), '.env'), quiet: true });

const buildConfig = (dbName) => ({
  username: process.env.DB_USER || 'timesheet_user',
  password: process.env.DB_PASSWORD || 'timesheet_secret_pass',
  database: dbName,
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5433),
  dialect: 'postgres',
  logging: process.env.DB_LOGGING === 'true' ? console.log : false,
  dialectOptions:
    process.env.DB_SSL === 'true'
      ? {
          ssl: {
            require: true,
            rejectUnauthorized: false,
          },
        }
      : {},
  define: {
    underscored: true,
    timestamps: true,
  },
});

module.exports = {
  development: buildConfig(process.env.DB_NAME || 'timesheet_db'),
  test: buildConfig(process.env.TEST_DB_NAME || 'timesheet_test_db'),
  production: buildConfig(process.env.DB_NAME || 'timesheet_db'),
};
